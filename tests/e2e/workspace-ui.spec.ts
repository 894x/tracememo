import { expect, test } from '@playwright/test'
import { launchTestApp } from './support/electron'
import { PRIMARY_NAV_ITEMS } from '../../src/renderer/src/components/layout/navigation'

test('theme menu synchronizes with appearance settings, system changes and reload', async () => {
  const { page, close } = await launchTestApp()
  try {
    const nav = page.getByRole('navigation', { name: '一级导航' })
    await nav.getByRole('button', { name: '设置' }).click()
    await page.getByRole('button', { name: '外观与行为' }).click()
    const trigger = page.getByRole('button', { name: /^显示主题，/ })
    const palette = (): Promise<string[]> =>
      page
        .locator('.settings-sidebar-list svg[data-cute-icon]')
        .evaluateAll((icons) => icons.map((icon) => getComputedStyle(icon).color))
    // Read the settled colors after the previous selection has finished fading.
    await expect.poll(async () => new Set(await palette()).size).toBe(2)
    const lightPalette = await palette()
    await expect(page.locator('.settings-sidebar-list svg[data-cute-icon] path[fill]')).toHaveCount(0)
    const headerTools = page.locator('.app-desktop-header')
    const guide = headerTools.locator('[data-cute-icon="BookOpen"]')
    const gear = headerTools.locator('[data-cute-icon="Settings"]')
    for (const icon of [guide, gear]) {
      await expect(icon).toHaveAttribute('fill', 'none')
      await expect(icon).toHaveCSS('stroke-width', '1.75px')
    }
    await trigger.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitemradio', { name: '浅色' })).toBeChecked()
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    await trigger.click()
    await page.getByRole('menuitemradio', { name: '深色' }).click()
    const root = page.locator('html')
    await expect(root).toHaveCSS('color-scheme', 'dark')
    await expect.poll(async () => new Set(await palette()).size).toBe(2)
    const darkPalette = await palette()
    expect(darkPalette).not.toEqual(lightPalette)
    await expect(page.getByRole('radio', { name: /^深色/ })).toBeChecked()
    await page.reload()
    await expect(trigger).toHaveAccessibleName('显示主题，深色')
    await trigger.click()
    await page.getByRole('menuitemradio', { name: '跟随系统' }).click()
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await expect(root).toHaveCSS('color-scheme', colorScheme)
      await expect(trigger).toHaveAccessibleName('显示主题，跟随系统')
    }
  } finally {
    await close()
  }
})

test('compact workspaces preserve drafts, inspector focus and all destinations', async () => {
  const { page, close } = await launchTestApp({ uiRedesignDemo: true })
  try {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const nav = page.getByRole('navigation', { name: '一级导航' })
    const destinations = nav.locator('button[data-destination]')
    await expect(destinations).toHaveCount(PRIMARY_NAV_ITEMS.length)
    await expect(destinations.locator('svg[data-cute-icon]')).toHaveCount(PRIMARY_NAV_ITEMS.length)
    await page.setViewportSize({ width: 1440, height: 900 })
    await nav.getByRole('button', { name: '问问微信' }).click()
    const input = page.getByPlaceholder(/例如：技术交流群/)
    await input.fill('待核对的群聊摘要')
    const evidence = page.locator('#ai-search-evidence-panel')
    const toggle = page.locator('button[aria-controls="ai-search-evidence-panel"]')
    await expect(evidence).toBeVisible()
    await toggle.click()
    await expect(evidence).toBeHidden()
    await toggle.click()
    await expect(evidence).toBeVisible()
    for (const [width, height] of [
      [1024, 768],
      [960, 640]
    ]) {
      await page.setViewportSize({ width, height })
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await toggle.click()
      await expect(evidence).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(evidence).toBeHidden()
      await expect(toggle).toBeFocused()
      await expect(input).toHaveValue('待核对的群聊摘要')
    }
    const inspectors = new Map([
      ['日报', '报告信息'],
      ['导出', '导出预览'],
      ['API', '运行状态']
    ])
    for (let index = 0; index < PRIMARY_NAV_ITEMS.length; index++) {
      const item = destinations.nth(index)
      await item.click()
      await expect(item).toHaveAttribute('aria-current', 'page')
      const label = (await item.getAttribute('aria-label')) ?? ''
      expect(label).not.toBe('')
      await expect(page.locator('.app-shell-main')).toHaveAccessibleName(label)
      const overflow = await page
        .locator('html, .app-shell, .app-shell-content, .app-shell-content > *')
        .evaluateAll((nodes) =>
          nodes
            .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1)
            .map((n) => n.className)
        )
      expect(overflow).toEqual([])
      const inspectorLabel = inspectors.get(label)
      if (inspectorLabel) {
        const open = page.getByRole('button', { name: inspectorLabel, exact: true })
        await open.click()
        const dialog = page.getByRole('dialog', { name: inspectorLabel })
        await expect(dialog).toBeVisible()
        await expect(dialog).toHaveCSS('width', '340px')
        expect(await dialog.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true)
        await page.keyboard.press('Escape')
        await expect(dialog).toBeHidden()
        await expect(open).toBeFocused()
      }
    }
    expect(errors).toEqual([])
  } finally {
    await close()
  }
})

test('model pickers use rounded surfaces, colored options and motion preferences', async () => {
  const { page, close } = await launchTestApp({ uiRedesignDemo: true })
  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const nav = page.getByRole('navigation', { name: '一级导航' })
    await nav.getByRole('button', { name: '日报' }).click()
    await page.getByRole('button', { name: '开始生成日报' }).click()
    await page.locator('.report-source-item').first().click()
    const model = page.getByRole('combobox', { name: '文字总结模型' })
    await expect(model.locator('[data-select-icon]')).toBeVisible()
    for (const surface of [model, page.locator('.report-source-sidebar')]) {
      await expect(surface).toHaveCSS('border-width', '0px')
      await expect(surface).toHaveCSS('border-radius', /^[1-9][0-9]*px$/)
    }
    await model.click()
    const popup = page.getByRole('listbox')
    await expect(popup).toBeVisible()
    await expect(popup).toHaveCSS('animation-name', 'tm-popup-in')
    await expect(popup.locator('[role="option"]:not(:has([data-select-icon]))')).toHaveCount(0)
    await expect(popup.getByRole('option').first()).toBeVisible()
    await expect(popup).toHaveCSS('border-width', '0px')
    await expect(popup).toHaveCSS('border-radius', '12px')
    await page.keyboard.press('Escape')
    await expect(model).toBeFocused()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await nav.getByRole('button', { name: '设置' }).click()
    await page.getByRole('button', { name: 'AI 模型' }).click()
    await page.getByRole('button', { name: '添加供应商' }).click()
    const preset = page.getByRole('combobox', { name: '快速模板' })
    await preset.click()
    await expect(popup).toHaveCSS('animation-name', 'none')
    const openAI = popup.getByRole('option', { name: 'OpenAI', exact: true })
    await expect(openAI.locator('[data-provider="openai"]')).toBeVisible()
    await openAI.click()
    await expect(preset.locator('[data-provider="openai"]')).toBeVisible()
    await expect(preset).toBeFocused()
  } finally {
    await close()
  }
})

test('log filters and calendar fit the compact settings pane', async () => {
  const { page, close } = await launchTestApp()
  try {
    await page
      .getByRole('navigation', { name: '一级导航' })
      .getByRole('button', { name: '设置' })
      .click()
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.getByRole('button', { name: '发送日志' }).click()
    const logFilters = page.getByRole('textbox', { name: '开始日期' })
    await expect(logFilters).toBeVisible()
    const logs = page.locator('.settings-page-panel > div').first()
    expect(await logs.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true)
    await logFilters.press('Alt+ArrowDown')
    const calendar = page.getByRole('dialog', { name: '开始日期日历' })
    await expect(calendar).toBeVisible()
    await expect(calendar).toHaveCSS('border-width', '0px')
    await page.keyboard.press('Escape')
    await expect(calendar).toBeHidden()
  } finally {
    await close()
  }
})

test('model identity fields stay readable and keep focus across edits and resizes', async () => {
  const { page, close } = await launchTestApp()
  try {
    await page.setViewportSize({ width: 960, height: 640 })
    await page
      .getByRole('navigation', { name: '一级导航' })
      .getByRole('button', { name: '设置' })
      .click()
    await page.getByRole('button', { name: 'AI 模型' }).click()
    await page.getByRole('button', { name: '添加供应商' }).click()
    const name = page.getByRole('textbox', { name: '模型名称', exact: true })
    const id = page.getByRole('textbox', { name: '模型 ID', exact: true })
    const tokens = page.getByRole('spinbutton', { name: '最大 Token 1' })
    await expect(id).toBeVisible()
    for (const field of [name, id]) {
      expect(await field.evaluate((node) => node.clientWidth)).toBeGreaterThanOrEqual(260)
      expect(await field.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
    }
    const longId = 'deployment-' + 'longmodelidentifier'.repeat(5)
    await id.fill(longId)
    await id.pressSequentially('-v2')
    await expect(id).toBeFocused()
    await expect(id).toHaveValue(longId + '-v2')
    await tokens.fill('1048576')
    await expect(tokens).toHaveValue('1048576')
    const fullValue = page.locator('[data-display-value="' + longId + '-v2"]')
    await expect(fullValue).toBeVisible()
    for (const width of [960, 1190, 1440]) {
      await page.setViewportSize({ width, height: 720 })
      expect(
        await fullValue.evaluate(
          (el) => el.clientHeight > 40 && el.scrollWidth <= el.clientWidth + 1
        )
      ).toBe(true)
      expect(
        await page.locator('.ai-model-row').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
      ).toBe(true)
    }
    await page.getByRole('button', { name: '新增模型' }).click()
    await expect(id).toHaveCount(2)
    await expect(id.first()).toHaveValue(longId + '-v2')
    await page.locator('.ai-model-row').last().getByRole('button', { name: '移除' }).click()
    await expect(id).toHaveValue(longId + '-v2')
  } finally {
    await close()
  }
})

test('chat and export search fields have room for their hints and results', async () => {
  const { page, close } = await launchTestApp({ uiRedesignDemo: true })
  try {
    await page.setViewportSize({ width: 960, height: 640 })
    await page.locator('.conversation-item').first().click()
    await page.getByRole('button', { name: '搜索当前聊天' }).click()
    for (const label of ['搜索当前聊天内容', '搜索聊天']) {
      if (label === '搜索聊天') {
        await page
          .getByRole('navigation', { name: '一级导航' })
          .getByRole('button', { name: '导出' })
          .click()
      }
      const field = page.getByRole('textbox', { name: label, exact: true })
      const fits = await field.evaluate((input: HTMLInputElement) => {
        const style = getComputedStyle(input)
        const area =
          input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
        const context = document.createElement('canvas').getContext('2d')!
        context.font = style.font
        return context.measureText(input.placeholder).width <= area
      })
      expect(fits).toBe(true)
      await field.fill('长文本输入测试')
      expect(await field.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
    }
  } finally {
    await close()
  }
})
