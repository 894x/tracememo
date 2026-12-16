import { EventEmitter } from 'node:events'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { showMigrationPrompt } from '../../src/main/migration-prompt'

const fixture = vi.hoisted(() => ({
  options: vi.fn(),
  html: '',
  action: 'dismiss',
  focused: vi.fn()
}))

vi.mock('electron', () => ({
  BrowserWindow: class extends EventEmitter {
    webContents = Object.assign(new EventEmitter(), {
      setWindowOpenHandler: vi.fn(),
      executeJavaScript: (script: string) => {
        const dismiss = { focus: fixture.focused, onclick: vi.fn() }
        const migrate = { onclick: vi.fn() }
        const keys = new EventEmitter()
        const choice = runInNewContext(script, {
          document: {
            getElementById: (id: string) => (id === 'dismiss' ? dismiss : migrate),
            addEventListener: keys.on.bind(keys)
          }
        })
        if (fixture.action === 'escape') keys.emit('keydown', { key: 'Escape' })
        else if (fixture.action === 'close') this.emit('closed')
        else if (fixture.action === 'dismiss') dismiss.onclick()
        else migrate.onclick({ isTrusted: fixture.action === 'confirm' })
        return choice
      }
    })

    constructor(options: unknown) {
      super()
      fixture.options(options)
    }

    loadURL(url: string): void {
      fixture.html = decodeURIComponent(url)
      if (fixture.action === 'fail') throw new Error('Synthetic load failure')
    }

    show = vi.fn()
    destroy = vi.fn()
    isDestroyed = (): boolean => false
  }
}))

const prompt = { type: 'question' as const, message: '迁移测试', detail: '<source> & </p>' }

describe('first launch migration consent', () => {
  it.each(['escape', 'close', 'dismiss', 'synthetic-click', 'fail'])(
    'defers on %s',
    async (action) => {
      fixture.action = action
      await expect(showMigrationPrompt(prompt)).resolves.toBe(false)
    }
  )

  it('accepts an explicit activation only on the question and renders the source as text', async () => {
    fixture.action = 'confirm'
    await expect(showMigrationPrompt(prompt)).resolves.toBe(true)
    expect(fixture.focused).toHaveBeenCalledOnce()
    expect(fixture.html).toContain('&lt;source&gt; &amp; &lt;/p&gt;')
    expect(fixture.options).toHaveBeenCalledWith(
      expect.objectContaining({
        frame: false,
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          devTools: false
        }
      })
    )
    await expect(showMigrationPrompt({ ...prompt, type: 'warning' })).resolves.toBe(false)
    expect(fixture.html).not.toContain('id="migrate"')
  })
})
