import { expect, test, type Locator } from '@playwright/test'
import { launchTestApp } from './support/electron'

test('Windows title controls operate the native window and respect a cancelled close', async () => {
  test.skip(process.platform !== 'win32', 'Other platforms use native window controls')
  const { app, page, close } = await launchTestApp()
  try {
    const win = await app.browserWindow(page)
    const controls = page.locator('[aria-label="窗口控制"]')
    const button = (name: string): Locator => controls.getByRole('button', { name, exact: true })
    await expect(controls).toBeVisible()
    expect(await win.evaluate((window) => window.isMenuBarVisible())).toBe(false)
    expect(await win.evaluate((window) => window.isResizable())).toBe(true)

    await button('最大化').click()
    await expect.poll(() => win.evaluate((window) => window.isMaximized())).toBe(true)
    await button('还原').click()
    await expect.poll(() => win.evaluate((window) => window.isMaximized())).toBe(false)

    await button('最小化').click()
    await expect.poll(() => win.evaluate((window) => window.isMinimized())).toBe(true)
    await win.evaluate((window) => window.restore())
    await expect.poll(() => win.evaluate((window) => window.isMinimized())).toBe(false)

    await button('关闭窗口').click()
    const prompt = page.getByRole('alertdialog', { name: '关闭 TraceMemo' })
    await expect(prompt).toBeVisible()
    await expect(prompt.getByRole('button', { name: '取消' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(prompt).toBeHidden()
    await expect(button('关闭窗口')).toBeFocused()
    await expect(controls).toBeVisible()
  } finally {
    await close()
  }
})

test('native close prompts once, ignores cancelled preferences and remembers the tray', async () => {
  const { app, page, close } = await launchTestApp({ mode: 'disconnected' })
  try {
    const win = await app.browserWindow(page)
    const prompt = page.getByRole('alertdialog', { name: '关闭 TraceMemo' })
    const remember = prompt.getByRole('checkbox', { name: /记住我的选择/ })
    const preference = (): Promise<string> =>
      page.evaluate(async () => (await window.api.getSettings()).settings.closeAction)
    await win.evaluate((window) => window.close())
    await expect(prompt).toBeVisible()
    await remember.click()
    await win.evaluate((window) => window.close())
    await expect(prompt).toHaveCount(1)
    await expect(remember).toBeChecked()
    await prompt.getByRole('button', { name: '取消' }).click()
    await expect(prompt).toBeHidden()
    expect(await preference()).toBe('ask')

    await win.evaluate((window) => window.close())
    await expect(remember).not.toBeChecked()
    await remember.click()
    await prompt.getByRole('button', { name: '最小化到托盘' }).click()
    await expect.poll(preference).toBe('tray')
    await expect.poll(() => win.evaluate((window) => window.isVisible())).toBe(false)
    await win.evaluate((window) => window.showInactive())
    await expect(prompt).toBeHidden()
    await win.evaluate((window) => window.close())
    await expect.poll(() => win.evaluate((window) => window.isVisible())).toBe(false)
    await expect(prompt).toBeHidden()
  } finally {
    await close()
  }
})

test('exit choice reaches the application quit path only after confirmation', async () => {
  const { app, page, close } = await launchTestApp()
  try {
    const win = await app.browserWindow(page)
    const requested = await app.evaluateHandle(({ app }) => {
      let quit = false
      app.once('before-quit', (event) => {
        event.preventDefault()
        quit = true
      })
      return () => quit
    })
    await win.evaluate((window) => window.close())
    const prompt = page.getByRole('alertdialog', { name: '关闭 TraceMemo' })
    await expect(prompt).toBeVisible()
    expect(await requested.evaluate((read) => read())).toBe(false)
    await prompt.getByRole('button', { name: '退出应用' }).click()
    await expect.poll(() => requested.evaluate((read) => read())).toBe(true)
    await expect(prompt).toBeHidden()
  } finally {
    await close()
  }
})
