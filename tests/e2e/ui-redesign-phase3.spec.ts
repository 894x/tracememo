import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'fs'
import { resolve } from 'path'
import { launchTestApp, type TestApplication } from './support/electron'

const visualNow = Date.parse('2026-08-19T14:46:40+08:00')
const output = resolve('ui-redesign-artifacts/phase3-c')

async function capture(page: Page, name: string): Promise<void> {
  mkdirSync(output, { recursive: true })
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.screenshot({
    path: resolve(output, `${name}.png`),
    animations: 'disabled',
    caret: 'hide'
  })
}

async function launchDemo(appearanceTheme: 'light' | 'dark' = 'light'): Promise<TestApplication> {
  const fixture = await launchTestApp({
    now: visualNow,
    appearanceTheme,
    uiRedesignDemo: true
  })
  await fixture.page.emulateMedia({
    reducedMotion: 'reduce',
    colorScheme: appearanceTheme
  })
  return fixture
}

async function openDemoAnswer(page: Page): Promise<void> {
  await page.getByRole('button', { name: '问问微信' }).click()
  await page
    .getByPlaceholder(/例如：技术交流群/)
    .fill('请总结北辰项目交流群的进展、风险与下一步，并核对原始消息。')
  await page.getByRole('button', { name: '开始分析' }).click()
  await expect(page.getByText('已生成回答')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText(/隔离的北辰项目交流群合成消息/)).toBeVisible()
  await expect(page.getByRole('button', { name: '选择证据 E8' })).toBeVisible()
}

test('phase 3 Native Workbench captures full and compact answer states', async () => {
  const fixture = await launchDemo()
  const pageErrors: Error[] = []
  fixture.page.on('pageerror', (error) => pageErrors.push(error))
  try {
    await fixture.page.getByRole('button', { name: '问问微信' }).click()
    await expect(fixture.page.getByRole('heading', { name: '问问微信' })).toBeVisible()
    await capture(fixture.page, 'navigation-light-1400x800')

    await fixture.page
      .getByPlaceholder(/例如：技术交流群/)
      .fill('请总结北辰项目交流群的进展、风险与下一步，并核对原始消息。')
    await fixture.page.getByRole('button', { name: '开始分析' }).click()
    await expect(fixture.page.getByText('已生成回答')).toBeVisible({ timeout: 15_000 })
    await expect(fixture.page.getByRole('button', { name: '选择证据 E8' })).toBeVisible()
    await capture(fixture.page, 'answer-light-1400x800')

    await fixture.page.getByRole('button', { name: /^范围：/ }).click()
    await expect(fixture.page.locator('#ai-search-scope-panel')).toBeVisible()
    await capture(fixture.page, 'advanced-filters-light-1400x800')
    await fixture.page.getByRole('button', { name: /^范围：/ }).click()

    await fixture.page.getByRole('button', { name: '收起证据面板' }).click()
    await expect(fixture.page.locator('#ai-search-evidence-panel')).toHaveClass(/is-collapsed/)
    await capture(fixture.page, 'answer-inspector-collapsed-1400x800')

    await fixture.page.setViewportSize({ width: 1000, height: 720 })
    await capture(fixture.page, 'answer-light-1000x720')
    expect(
      await fixture.page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(1000)

    await fixture.close()
  } finally {
    if (!fixture.page.isClosed()) await fixture.close()
  }
  expect(pageErrors).toEqual([])
})

test('phase 3 captures dark mode, extensions, pinned unread and archive regression', async () => {
  const fixture = await launchDemo('dark')
  const pageErrors: Error[] = []
  fixture.page.on('pageerror', (error) => pageErrors.push(error))
  try {
    await openDemoAnswer(fixture.page)
    await capture(fixture.page, 'answer-dark-1400x800')
    await fixture.page.setViewportSize({ width: 1000, height: 720 })
    await capture(fixture.page, 'answer-dark-1000x720')
    expect(
      await fixture.page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(1000)
    await fixture.page.setViewportSize({ width: 1400, height: 800 })

    await fixture.page.getByRole('button', { name: /关键词机器人/ }).waitFor({ state: 'visible' })
    await capture(fixture.page, 'navigation-pinned-unread-dark-1400x800')
    await fixture.page.getByRole('button', { name: '扩展', exact: true }).click()
    await expect(fixture.page.getByRole('listbox', { name: '已安装扩展' })).toBeVisible()
    await expect(fixture.page.getByText('运行中', { exact: true })).toBeVisible()
    await capture(fixture.page, 'extensions-installed-dark-1400x800')
    await fixture.page.getByRole('button', { name: /^官方模板/ }).click()
    await expect(fixture.page.getByText('智能群聊监控', { exact: true })).toBeVisible()
    await capture(fixture.page, 'extensions-templates-dark-1400x800')

    await fixture.page.getByRole('button', { name: '档案' }).click()
    await fixture.page.getByText('北辰项目交流群', { exact: true }).click()
    await expect(fixture.page.getByText(/今天可以合入界面和索引修复/)).toBeVisible()
    await capture(fixture.page, 'archive-regression-dark-1400x800')
  } finally {
    await fixture.close()
  }
  expect(pageErrors).toEqual([])
})

test('phase 3 captures light extension templates and keyboard navigation', async () => {
  const fixture = await launchDemo()
  const pageErrors: Error[] = []
  fixture.page.on('pageerror', (error) => pageErrors.push(error))
  try {
    await fixture.page.getByRole('button', { name: '扩展', exact: true }).click()
    await expect(fixture.page.getByRole('listbox', { name: '已安装扩展' })).toBeVisible()
    await capture(fixture.page, 'extensions-installed-light-1400x800')
    await fixture.page.getByRole('button', { name: /^官方模板/ }).click()
    await expect(fixture.page.getByText('智能群聊监控', { exact: true })).toBeVisible()
    await capture(fixture.page, 'extensions-templates-light-1400x800')

    await fixture.page.getByRole('button', { name: '问问微信' }).focus()
    await fixture.page.keyboard.press('Tab')
    expect(
      await fixture.page.evaluate(
        () =>
          document.activeElement instanceof HTMLElement &&
          document.activeElement !== document.body &&
          document.activeElement.tabIndex >= 0
      )
    ).toBe(true)
  } finally {
    await fixture.close()
  }
  expect(pageErrors).toEqual([])
})

test('desktop header preserves unread counts, overflow items and compact navigation', async () => {
  const fixture = await launchDemo()
  const { page } = fixture
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    const header = page.locator('.app-desktop-header')
    const nav = header.getByRole('navigation', { name: '一级导航' })
    const pages = nav.locator('.primary-nav-pages')
    const current = nav.getByRole('button', { name: '问问微信' })
    await current.click()
    await expect(page.getByRole('heading', { name: '问问微信' })).toBeVisible()
    await expect(header).toHaveCSS('height', '48px')
    await expect(header).toHaveCSS('-webkit-app-region', 'drag')
    await expect(pages).toHaveCSS('-webkit-app-region', 'no-drag')
    await expect(current.locator('.primary-nav-label')).toBeVisible()
    await expect(current.locator('svg')).toBeHidden()
    await expect(nav.locator('[data-pinned-extension-id]')).toHaveCount(4)
    await expect(nav.locator('[data-badge-kind="pinned-unread"]')).toHaveText([
      '1',
      '9',
      '99',
      '99+'
    ])
    await capture(page, 'navigation-unread-expanded-light-1440x900')

    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
      [960, 640]
    ]) {
      await page.setViewportSize({ width, height })
      await expect(header).toHaveCSS('width', width + 'px')
      await expect(nav.locator('[data-pinned-extension-id]')).toHaveCount(width === 1440 ? 4 : 1)
      expect(await header.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
      expect(await pages.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
      const dragWidth = await nav
        .locator('.app-header-spacer')
        .evaluate((n) => n.getBoundingClientRect().width)
      expect(dragWidth).toBeGreaterThanOrEqual(32)
      const content = await page.locator('.app-shell-main').boundingBox()
      expect(content).toMatchObject({ x: 0, y: 48, width, height: height - 48 })
    }
    const more = nav.getByRole('button', { name: /^更多固定扩展/ })
    await more.click()
    const menu = page.getByRole('menu')
    await expect(menu.getByRole('menuitem')).toHaveCount(3)
    await expect(menu.locator('[data-badge-kind="pinned-unread"]')).toHaveText(['9', '99', '99+'])
    await capture(page, 'navigation-pinned-menu-light-960x640')
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()

    await nav.getByRole('button', { name: '设置', exact: true }).click()
    await page.getByRole('button', { name: '外观与行为' }).click()
    await page.getByRole('switch', { name: '紧凑布局' }).click()
    await expect(current.locator('.primary-nav-label')).toBeHidden()
    await expect(current.locator('svg')).toBeVisible()
    await current.click()
    await expect(current).toHaveAttribute('aria-current', 'page')
    const iconCenters = await pages.locator('button').evaluateAll((items) =>
      items.map((item) => {
        const button = item.getBoundingClientRect()
        const icon = item.querySelector('svg')!.getBoundingClientRect()
        return Math.abs(icon.left + icon.width / 2 - (button.left + button.width / 2))
      })
    )
    expect(iconCenters.every((offset) => offset < 0.6)).toBe(true)
    await capture(page, 'navigation-unread-compact-light-960x640')
  } finally {
    await fixture.close()
  }
})
