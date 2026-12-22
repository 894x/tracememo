import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { callQwen, decodeQwen, qwenEndpoint } from '../../src/main/services/qwen-ocr'
import { ocrStatus, changeOcr, previewOcr, desktopOcr } from '../../src/main/services/ocr-provider'
import {
  defaultOcrConfig,
  type CustomOcrConfig,
  endpointError
} from '../../src/shared/ocr-provider'
import { createServer } from 'node:http'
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
const config = { ...defaultOcrConfig, apiKey: 'test-only-placeholder' }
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
    expect(desktopOcr()).toBeUndefined()
    expect(changeOcr({ action: 'save', input: config, activate: false })).toMatchObject({
      active: 'system',
      profiles: [{ hasKey: true }]
    })
    expect(ocrStatus().profiles[0]).not.toHaveProperty('apiKey')
    expect(desktopOcr()).toBeUndefined()
    expect((await previewOcr(defaultOcrConfig, png)).lineCount).toBe(1)
    expect(changeOcr({ action: 'save', input: defaultOcrConfig, activate: true }).active).toBe(
      'qwen'
    )
    const cloud = desktopOcr()!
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
    changeOcr({ action: 'select', id: 'system' })
    await expect(cloud(image)).rejects.toThrow('改变')
    expect(post).toHaveBeenCalledTimes(2)
    expect(changeOcr({ action: 'delete', id: 'qwen' }).profiles).toEqual([])
    fixture.available = false
    expect(changeOcr({ action: 'save', input: config, activate: true }).error).toContain('安全存储')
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
    const result = await previewOcr(config, png)
    expect(result.error).toContain('401')
    expect(result.error).not.toContain(config.apiKey)
  })
})

const custom: CustomOcrConfig = {
  kind: 'custom',
  id: '',
  name: '本机',
  endpoint: 'http://127.0.0.1:8090/ocr',
  protocol: 'paddle',
  auth: 'none',
  model: ''
}
describe('OCR 供应商', () => {
  it('迁移已启用的旧配置，多个供应商独立保存并可删除', () => {
    writeFileSync(
      join(fixture.dir, 'qwen-ocr.bin'),
      JSON.stringify({
        enabled: true,
        model: config.model,
        workspace: '',
        region: config.region,
        apiKey: config.apiKey
      })
    )
    expect(ocrStatus().active).toBe('qwen')
    const next = changeOcr({ action: 'save', input: custom, activate: false })
    expect(next.profiles).toHaveLength(2)
    expect(next.active).toBe('qwen')
    const id = next.profiles[1].id
    const qwen = desktopOcr()!
    changeOcr({ action: 'select', id })
    return expect(qwen(image))
      .rejects.toThrow('改变')
      .then(() => {
        expect(changeOcr({ action: 'delete', id }).active).toBe('system')
        expect(ocrStatus().profiles).toEqual([{ ...defaultOcrConfig, hasKey: true }])
      })
  })
  it('本机 HTTP 接口实测 PaddleOCR 原图和通用 JSON，校验坐标与鉴权', async () => {
    const requests: { auth?: string; key?: string; body: unknown }[] = []
    const server = createServer((req, res) => {
      let body = ''
      req.on('data', (chunk) => {
        body += chunk
      })
      req.on('end', () => {
        requests.push({
          auth: req.headers.authorization,
          key: req.headers['x-api-key'] as string,
          body: JSON.parse(body)
        })
        res.setHeader('Content-Type', 'application/json')
        res.end(
          JSON.stringify(
            req.url === '/ocr'
              ? {
                  errorCode: 0,
                  result: {
                    ocrResults: [
                      {
                        prunedResult: {
                          rec_texts: ['示例'],
                          rec_scores: [0.98],
                          rec_polys: [
                            [
                              [10, 10],
                              [90, 10],
                              [90, 40],
                              [10, 40]
                            ]
                          ]
                        }
                      }
                    ]
                  }
                }
              : { lines: [{ text: '测试', box: [20, 10, 120, 40] }] }
          )
        )
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const address = server.address()
      if (!address || typeof address === 'string') throw Error()
      const host = 'http://127.0.0.1:' + address.port
      const saved = changeOcr({
        action: 'save',
        input: { ...custom, endpoint: host + '/ocr' },
        activate: true
      })
      expect(saved.error).toBeUndefined()
      expect((await desktopOcr()!(image))[0]).toEqual({
        text: '示例',
        confidence: 0.98,
        boundingBox: { x: 0.05, y: 0.1, width: 0.4, height: 0.3 }
      })
      expect(requests[0]).toMatchObject({
        auth: undefined,
        body: { file: 'AA==', fileType: 1, visualize: false }
      })
      const data = {
        ...custom,
        endpoint: host + '/v1',
        name: '自建',
        model: 'm1',
        protocol: 'json',
        auth: 'apiKey',
        apiKey: 'fixture'
      } as const
      expect((await previewOcr(data, png)).lineCount).toBe(1)
      expect(requests[1]).toMatchObject({ key: 'fixture', body: { image: png, model: 'm1' } })
      const { profiles } = changeOcr({
        action: 'save',
        input: { ...data, auth: 'bearer' },
        activate: true
      })
      expect(profiles[1]).not.toHaveProperty('apiKey')
      expect((await desktopOcr()!(image))[0].boundingBox.width).toBe(0.5)
      expect(requests[2].auth).toBe('Bearer fixture')
      expect(
        (
          await previewOcr(
            { ...data, id: profiles[1].id, apiKey: '', auth: 'bearer', endpoint: host + '/other' },
            png
          )
        ).error
      ).toContain('API Key')
      expect(requests).toHaveLength(3)
    } finally {
      server.close()
    }
  })
  it('纯文本、坐标缺失或越界不用于发送，配置损坏不回退', async () => {
    const post = vi.fn()
    vi.stubGlobal('fetch', post)
    const input = { ...custom, protocol: 'json' } as const
    changeOcr({ action: 'save', input, activate: true })
    for (const data of [
      { text: '示例' },
      {
        lines: [
          { text: '示例', box: [1, 2, 40, 50] },
          { text: '额外', box: [0, 0, 900, 30] }
        ]
      }
    ]) {
      post.mockResolvedValue({ ok: true, json: async () => data })
      expect((await previewOcr(input, png)).lineCount).toBe(0)
      await expect(desktopOcr()!(image)).rejects.toThrow('坐标')
    }
    writeFileSync(join(fixture.dir, 'qwen-ocr.bin'), 'invalid')
    expect(() => desktopOcr()).toThrow('无法读取')
    expect(changeOcr({ action: 'reset' })).toEqual({ active: 'system', profiles: [] })
  })
  it('拒绝明文公网、URL 内的凭据和查询参数', () => {
    for (const url of [
      'http://example.com',
      'https://a:b@my.local/ocr',
      'file:///x',
      'http://localhost.example',
      'https://example.com/?key=test'
    ])
      expect(endpointError(url)).toBeTruthy()
    for (const url of [
      'http://localhost:8090/ocr',
      'http://192.168.1.2/ocr',
      'https://example.com/ocr'
    ])
      expect(endpointError(url)).toBe('')
  })
})
