import { test, expect } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import electron from 'electron'

test('Windows 冷启动跨目录迁移真实 IndexedDB、拒收设置和本地草稿', () => {
  test.skip(process.platform !== 'win32')
  test.slow()
  fs.mkdirSync('artifacts', { recursive: true })
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-home-'))
  const target = fs.mkdtempSync(path.resolve('artifacts', 'profile-smoke-'))
  try {
    fs.writeFileSync(
      path.join(home, 'fixture.html'),
      '<!doctype html><meta charset="utf-8"><title>Fixture</title>'
    )
    for (const step of ['seed', 'check', 'clean']) {
      const run = spawnSync(
        String(electron),
        [path.resolve('tests/e2e/support/profile-main.cjs')],
        {
          env: { ...process.env, TM_TEST_HOME: home, TM_TEST_TARGET: target, TM_TEST_STEP: step },
          timeout: 25000,
          encoding: 'utf8',
          windowsHide: true
        }
      )
      expect(run.status, run.stderr + run.stdout).toBe(0)
      const state = JSON.parse(fs.readFileSync(path.join(home, step + '.json'), 'utf8'))
      expect(state.error).toBeUndefined()
      expect(state.root).toBe(
        step === 'seed' ? path.join(home, 'TraceMemo') : path.join(target, 'TraceMemo-Data')
      )
      expect(state.session).toBe(state.root)
      expect(state.copies).toBe(step === 'check' ? 1 : 0)
      expect(state.result).toEqual([['测试资源'], ['test-only'], '草稿'])
    }
    expect(fs.existsSync(path.join(home, 'TraceMemo', 'IndexedDB'))).toBe(false)
  } finally {
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 4 })
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 4 })
  }
})
