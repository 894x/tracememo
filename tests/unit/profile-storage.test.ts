import { it, describe, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { ProfileStorage } from '../../src/main/profile-storage'
import { profileMarker } from '../../src/main/profile-files'
import type { ProfileRequest } from '../../src/shared/profile-storage'

let dir: string, home: string, other: string, store: ProfileStorage
function put(root: string, name: string, content = 'value'): void {
  const file = path.join(root, name)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
}
function launch(version = '0.1.0'): ProfileStorage {
  const app = new ProfileStorage(home, version, true)
  app.start()
  return app
}
function run(request: ProfileRequest, external = false): void {
  const plan = store.preview(request, other, external, [])
  store.schedule(plan.token)
  store.close()
  store = launch()
}
beforeEach(() => {
  dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-profile-test-')))
  home = path.join(dir, 'TraceMemo')
  other = path.join(dir, 'drive')
  fs.mkdirSync(other)
  store = launch()
  put(home, 'IndexedDB/fixture/table', '资源与推广')
  put(home, 'Local Storage/leveldb/000003.log', '草稿')
  put(home, 'settings.json', '{}')
  put(home, 'models/speech/data')
  put(home, 'cache/voice-transcripts.sqlite')
  put(home, 'channel-backups/backup.json')
  put(home, 'extensions/test/index.js')
  put(home, 'qwen-ocr.bin')
  put(home, 'knowledge/fixture/index')
  put(home, 'image-text-index/fixture/index')
})
afterEach(() => {
  store?.close()
  fs.rmSync(dir, { recursive: true, force: true })
})
describe('应用数据存储', () => {
  it('重启时迁移，原目录保留、按内容校验后可清理，再迁回系统盘', () => {
    const plan = store.preview({ action: 'move' }, other, false, [])
    expect(() => store.schedule('invalid')).toThrow()
    store.schedule(plan.token)
    expect(fs.existsSync(plan.target)).toBe(false)
    store.close()
    store = launch()
    expect(store.root).toBe(plan.target)
    const summary = store.summary(false)
    expect(summary.models).toBeGreaterThan(0)
    expect(summary.backups).toBeGreaterThan(0)
    expect(summary.browser).toBeGreaterThan(0)
    expect(summary.copies[0].bytes).toBe(summary.bytes)
    for (const name of [
      'IndexedDB/fixture/table',
      'Local Storage/leveldb/000003.log',
      'knowledge/fixture/index',
      'qwen-ocr.bin',
      'extensions/test/index.js',
      'cache/voice-transcripts.sqlite'
    ]) {
      expect(fs.readFileSync(path.join(store.root, name))).toEqual(
        fs.readFileSync(path.join(home, name))
      )
    }
    run({ action: 'cleanup', id: summary.copies[0].id })
    expect(fs.existsSync(path.join(home, 'IndexedDB/fixture/table'))).toBe(false)
    expect(store.summary(false).copies).toHaveLength(0)
    run({ action: 'default' })
    expect(store.root).toBe(home)
    expect(fs.readFileSync(path.join(home, 'IndexedDB/fixture/table'), 'utf8')).toBe('资源与推广')
  })
  it('保留独立索引和原位待清理索引，不把旧索引复制到新目录', () => {
    const external = path.join(dir, 'TraceMemo-Indexes')
    put(external, 'knowledge/db')
    put(home, 'settings.json', JSON.stringify({ indexStorageRoot: external }))
    run({ action: 'move' }, true)
    expect(fs.existsSync(path.join(store.root, 'knowledge'))).toBe(false)
    run({ action: 'cleanup', id: store.summary(true).copies[0].id }, true)
    expect(fs.existsSync(path.join(home, 'knowledge/fixture/index'))).toBe(true)
    expect(fs.existsSync(path.join(external, 'knowledge/db'))).toBe(true)
  })
  it('备份与恢复不覆盖当前目录，版本号变化只备份一次', () => {
    run({ action: 'backup' })
    const copy = store.summary(false).copies[0]
    expect(store.root).toBe(home)
    put(home, 'IndexedDB/fixture/table', '新数据')
    run({ action: 'restore', id: copy.id })
    expect(fs.readFileSync(path.join(store.root, 'IndexedDB/fixture/table'), 'utf8')).toBe(
      '资源与推广'
    )
    expect(fs.readFileSync(path.join(home, 'IndexedDB/fixture/table'), 'utf8')).toBe('新数据')
    store.close()
    store = launch('0.2.0')
    expect(store.summary(false).copies[0]).toMatchObject({ kind: 'upgrade', version: '0.1.0' })
    store.close()
    store = launch('0.2.0')
    expect(store.summary(false).copies).toHaveLength(3)
  })
  it('首次接管旧安装时先备份，重复启动同一版本不重复备份', () => {
    const legacy = path.join(dir, 'Legacy')
    put(legacy, 'IndexedDB/data', 'fixture')
    const next = new ProfileStorage(legacy, '0.2.0', true)
    next.start()
    const archive = next.summary(false).copies[0]
    expect(archive).toMatchObject({ kind: 'upgrade', version: '旧版' })
    expect(fs.readFileSync(path.join(archive.root, 'IndexedDB/data'), 'utf8')).toBe('fixture')
    next.close()
    const again = new ProfileStorage(legacy, '0.2.0', true)
    again.start()
    expect(again.summary(false).copies).toHaveLength(1)
    again.close()
  })
  it('位置记录丢失且旧目录已清理时不会重新创建默认库', () => {
    run({ action: 'move' })
    run({ action: 'cleanup', id: store.summary(false).copies[0].id })
    store.close()
    fs.unlinkSync(path.join(home + '-Storage', 'location.json'))
    expect(() => launch()).toThrow('位置记录丢失')
    expect(fs.existsSync(home)).toBe(false)
  })
  it('外部盘丢失、换盘和位置记录损坏时阻止打开空库', () => {
    run({ action: 'move' })
    const root = store.root
    store.close()
    fs.renameSync(root, root + '-offline')
    expect(() => launch()).toThrow('目录不存在')
    expect(fs.existsSync(root)).toBe(false)
    put(root, profileMarker, 'unknown')
    expect(() => launch()).toThrow('身份')
    put(home + '-Storage', 'location.json', 'bad')
    expect(() => launch()).toThrow()
  })
  it('目标被占用和源文件变化时不会删除或覆盖内容', () => {
    const plan = store.preview({ action: 'move' }, other, false, [])
    store.schedule(plan.token)
    put(plan.target, 'unrelated.txt', 'keep')
    store.close()
    store = launch()
    expect(store.root).toBe(home)
    expect(store.summary(false).error).toContain('目标已存在')
    expect(fs.readFileSync(path.join(plan.target, 'unrelated.txt'), 'utf8')).toBe('keep')
    run({ action: 'backup' })
    const copy = store.summary(false).copies[0]
    put(copy.root, 'qwen-ocr.bin', 'other')
    run({ action: 'restore', id: copy.id })
    expect(store.summary(false).error).toContain('备份已变化')
    run({ action: 'cleanup', id: copy.id })
    expect(store.summary(false).error).toContain('旧副本内容已变动')
    expect(fs.existsSync(path.join(copy.root, 'settings.json'))).toBe(true)
  })
  it('拒绝嵌套、微信目录、符号链接和非空目标', () => {
    expect(() => store.preview({ action: 'move' }, home, false, [])).toThrow()
    expect(() => store.preview({ action: 'move' }, other, false, [other])).toThrow()
    fs.symlinkSync(other, path.join(home, 'junction'), 'junction')
    expect(() => store.preview({ action: 'move' }, other, false, [])).toThrow('链接')
  })
})
