import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  callQwen,
  decodeQwen,
  qwenEndpoint,
  qwenStatus,
  saveQwen,
  desktopQwen,
  previewQwen
} from '../../src/main/services/qwen-ocr'
import { defaultOcrConfig } from '../../src/shared/qwen-ocr'
const fixture = vi.hoisted(() => ({ dir: '', available: true }))
vi.mock('electron', () => ({
  app: { getPath: () => fixture.dir },
  nativeImage: { createFromDataURL: () => ({ getSize: () => ({ width: 200, height: 100 }) }) },
  safeStorage: {
    isEncryptionAvailable: () => fixture.available,
    getSelectedStorageBackend: () => 'test',
    encryptString: (s: string) => Buffer.from(s),
    decryptString: (s: Buffer) => s.toString()
  }
}))
const config = { ...defaultOcrConfig, apiKey: 'test-only-placeholder', enabled: true }
const png = 'data:image/png;base64,AA=='
const reply = {
  output: {
    choices: [
      {
        finish_reason: 'stop',
        message: {
          content: [
            {
              ocr_result: {
                words_info: [{ text: '测试群 (123)', location: [20, 10, 120, 10, 120, 40, 20, 40] }]
              }
            }
          ]
        }
      }
    ]
  }
}
const image = {
  getSize: () => ({ width: 200, height: 100 }),
  toPNG: () => Buffer.from([0])
} as Electron.NativeImage
beforeEach(() => {
  fixture.dir = mkdtempSync(join(tmpdir(), 'tm-qwen-test-'))
  fixture.available = true
})
afterEach(() => {
  vi.unstubAllGlobals()
  rmSync(fixture.dir, { recursive: true, force: true })
})
describe('千问 OCR', () => {
  it('固定官方地域，禁止域名注入', () => {
    expect(qwenEndpoint(config)).toContain(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation'
    )
    expect(qwenEndpoint({ ...config, region: 'ap-southeast-1' })).toContain(
      'dashscope-intl.aliyuncs.com'
    )
    expect(qwenEndpoint({ ...config, workspace: 'ws-123' })).toContain(
      'ws-123.cn-beijing.maas.aliyuncs.com'
    )
    expect(() => qwenEndpoint({ ...config, workspace: 'host.invalid/' })).toThrow()
    expect(() => qwenEndpoint({ ...config, region: 'us-east-1' })).toThrow()
  })
  it('配置和测试结果不回传密钥，仅显式开启后改用云端，停用后已打开的会话失效', async () => {
    const post = vi.fn().mockResolvedValue({ ok: true, json: async () => reply })
    vi.stubGlobal('fetch', post)
    expect(desktopQwen()).toBeUndefined()
    expect(saveQwen({ ...config, enabled: false })).toMatchObject({ enabled: false, hasKey: true })
    expect(qwenStatus()).not.toHaveProperty('apiKey')
    expect(desktopQwen()).toBeUndefined()
    expect((await previewQwen(defaultOcrConfig, png)).lineCount).toBe(1)
    expect(saveQwen({ ...defaultOcrConfig, enabled: true }).enabled).toBe(true)
    const cloud = desktopQwen()!
    expect((await cloud(image))[0]).toMatchObject({
      text: '测试群 (123)',
      boundingBox: { x: 0.1, y: 0.1, width: 0.5, height: 0.3 }
    })
    const options = post.mock.calls[0][1]
    expect(options.redirect).toBe('error')
    expect(options.headers.Authorization).toBe('Bearer ' + config.apiKey)
    expect(JSON.parse(options.body)).toMatchObject({
      model: 'qwen3.5-ocr',
      input: { messages: [{ role: 'user', content: [{ image: png, enable_rotate: false }] }] },
      parameters: { ocr_options: { task: 'advanced_recognition' } }
    })
    saveQwen(defaultOcrConfig)
    await expect(cloud(image)).rejects.toThrow('改变')
    expect(post).toHaveBeenCalledTimes(2)
    expect(saveQwen(null).hasKey).toBe(false)
    fixture.available = false
    expect(saveQwen(config).error).toContain('安全存储')
  })
  it('无坐标或截断不能用于桌面发送，错误不包含服务端正文和密钥', async () => {
    const plain = { output: { choices: [{ message: { content: [{ text: '测试群 (123)' }] } }] } }
    expect(() => decodeQwen(plain, 200, 100, true)).toThrow('坐标')
    expect(decodeQwen(plain, 200, 100, false).text).toContain('测试群')
    expect(() =>
      decodeQwen(
        { output: { choices: [{ ...reply.output.choices[0], finish_reason: 'length' }] } },
        200,
        100,
        true
      )
    ).toThrow('不完整')
    const send = vi.fn().mockResolvedValue({ ok: false, status: 401, text: () => config.apiKey })
    vi.stubGlobal('fetch', send)
    await expect(callQwen(config, 'https://example.invalid', 200, 100, true)).rejects.toThrow(
      '本地图片'
    )
    expect(send).not.toHaveBeenCalled()
    const result = await previewQwen(config, png)
    expect(result.error).toContain('401')
    expect(result.error).not.toContain(config.apiKey)
  })
})
