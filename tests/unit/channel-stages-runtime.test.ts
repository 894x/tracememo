import { it, expect, vi, afterEach } from 'vitest'
import { EventEmitter } from 'node:events'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerChannelRuntime } from '../../src/main/services/channel-runtime'

type Handler = (event: unknown, ...args: unknown[]) => unknown
const fixture = vi.hoisted(() => ({ dir: '', bindings: new Map<string, Handler>() }))
vi.mock('electron', () => ({
  app: { getPath: () => fixture.dir },
  shell: { openPath: vi.fn() },
  ipcMain: { handle: (name: string, handler: Handler) => fixture.bindings.set(name, handler) }
}))
afterEach(() => {
  vi.useRealTimers()
  fixture.bindings.clear()
})
it('主进程检查时钟重设后不叠加，切换主文档和退出窗口时停表', () => {
  vi.useFakeTimers()
  registerChannelRuntime()
  const sender = Object.assign(new EventEmitter(), { isDestroyed: () => false, send: vi.fn() })
  const tick = fixture.bindings.get('channels:clock')!
  tick({ sender }, 2000)
  vi.advanceTimersByTime(4000)
  expect(sender.send).toHaveBeenCalledTimes(2)
  tick({ sender }, 10000)
  sender.emit('did-start-navigation', { isMainFrame: false })
  vi.advanceTimersByTime(10000)
  expect(sender.send).toHaveBeenCalledTimes(3)
  sender.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false })
  vi.advanceTimersByTime(10000)
  expect(sender.send).toHaveBeenCalledTimes(3)
  tick({ sender }, 2000)
  sender.emit('destroyed')
  expect(vi.getTimerCount()).toBe(0)
})
it('自动备份在本地按账号独立轮换，保留最新七份', async () => {
  fixture.dir = await mkdtemp(join(tmpdir(), 'tracememo-fixture-backup-'))
  try {
    registerChannelRuntime()
    const backup = fixture.bindings.get('channels:backup')!
    let now = 10000000
    vi.spyOn(Date, 'now').mockImplementation(() => now++)
    await backup({}, 'sample-b', '{"item":"other"}')
    for (let i = 0; i < 9; i++) await backup({}, 'sample-a', JSON.stringify({ item: i }))
    const dir = join(fixture.dir, 'channel-backups')
    const files = await readdir(dir)
    expect(files).toHaveLength(8)
    expect(files.every((f) => f.endsWith('.json') && !f.includes('sample-'))).toBe(true)
    const items = await Promise.all(
      files.map(async (f) => JSON.parse(await readFile(join(dir, f), 'utf8')).item)
    )
    expect(items).toEqual(expect.arrayContaining(['other', 2, 3, 4, 5, 6, 7, 8]))
  } finally {
    await rm(fixture.dir, { recursive: true, force: true })
  }
})
