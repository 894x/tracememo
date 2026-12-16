import { expect, test, type Locator } from '@playwright/test'
import { launchTestApp } from './support/electron'

const scrollTop = (region: Locator): Promise<number> => region.evaluate((node) => node.scrollTop)

async function viewportSize(region: Locator): Promise<[number, number]> {
  const box = await region.evaluate((node: HTMLElement) => ({
    width: node.clientWidth,
    height: node.clientHeight,
    outerWidth: node.offsetWidth
  }))
  expect(box.width).toBeGreaterThan(0)
  expect(box.height).toBeGreaterThan(0)
  expect(box.outerWidth).toBe(box.width)
  return [box.width, box.height]
}

async function expectOverflow(region: Locator): Promise<void> {
  await expect
    .poll(() => region.evaluate((node) => node.scrollHeight - node.clientHeight))
    .toBeGreaterThan(0)
}

test('archive scrolling reserves no gutter when virtual contacts and messages overflow', async () => {
  const { page, close } = await launchTestApp({ largeContacts: 1500, uiRedesignDemo: true })
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 960, height: 640 })
    const contacts = page.locator('.conversation-list')
    await expectOverflow(contacts)
    const contactSize = await viewportSize(contacts)
    const search = page.getByRole('searchbox', { name: '搜索会话' })
    await search.fill('北辰项目交流群')
    await expect
      .poll(() => contacts.evaluate((node) => node.scrollHeight <= node.clientHeight))
      .toBe(true)
    expect(await viewportSize(contacts)).toEqual(contactSize)

    await contacts.getByText('北辰项目交流群', { exact: true }).click()
    const messages = page.locator('.message-list.wechat-message-list')
    await expectOverflow(messages)
    await expect.poll(() => scrollTop(messages)).toBeGreaterThan(0)
    const messageSize = await viewportSize(messages)
    const latest = await scrollTop(messages)
    await messages.hover()
    await page.mouse.wheel(0, -240)
    await expect.poll(() => scrollTop(messages)).toBeLessThan(latest)
    expect(await viewportSize(messages)).toEqual(messageSize)

    await search.clear()
    await expectOverflow(contacts)
    await contacts.hover()
    await page.mouse.wheel(0, 320)
    await expect.poll(() => scrollTop(contacts)).toBeGreaterThan(0)
    expect(await viewportSize(contacts)).toEqual(contactSize)
    expect(await viewportSize(messages)).toEqual(messageSize)
  } finally {
    await close()
  }
})

test('keyboard scrolling works in compact settings and an overflowing contact picker', async () => {
  const { page, close } = await launchTestApp({ largeContacts: 60 })
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 960, height: 640 })
    const nav = page.getByRole('navigation', { name: '一级导航' })
    await nav.getByRole('button', { name: '设置' }).click()
    const settings = page.locator('.settings-page-scroll')
    await expectOverflow(settings)
    const size = await viewportSize(settings)
    await settings.getByRole('button', { name: '切换账号' }).focus()
    const start = await scrollTop(settings)
    await page.keyboard.press('PageDown')
    await expect.poll(() => scrollTop(settings)).toBeGreaterThan(start)
    expect(await viewportSize(settings)).toEqual(size)

    await nav.getByRole('button', { name: '问问微信' }).click()
    await page.getByRole('button', { name: /^范围：/ }).click()
    await page.getByRole('button', { name: '单聊专属' }).click()
    const trigger = page.getByRole('combobox', { name: '选择单聊联系人' })
    await trigger.click()
    const popup = page.getByRole('listbox')
    const last = popup.getByRole('option').last()
    await expect(last).not.toBeInViewport()
    // The select's keyboard viewport and the measured scroll area must be one node.
    const options = popup.locator('[data-radix-select-viewport][data-radix-scroll-area-viewport]')
    const thumb = popup.locator('.tm-scroll-rail > div')
    const before = await viewportSize(options)
    const initial = await scrollTop(options)
    const offset = (): Promise<number> => thumb.evaluate((node) => node.getBoundingClientRect().top)
    const firstOffset = await offset()
    await page.keyboard.press('End')
    await expect(last).toBeFocused()
    await expect(last).toBeInViewport()
    await expect.poll(() => scrollTop(options)).toBeGreaterThan(initial)
    await expect.poll(offset).toBeGreaterThan(firstOffset)
    expect(await viewportSize(options)).toEqual(before)
    await page.keyboard.press('Escape')
    await expect(popup).toBeHidden()
    await expect(trigger).toBeFocused()
  } finally {
    await close()
  }
})

test('an idle overlay can be revealed at the edge and dragged without resizing the list', async () => {
  const { page, close } = await launchTestApp({ largeContacts: 1500, appearanceTheme: 'dark' })
  try {
    await page.setViewportSize({ width: 960, height: 640 })
    const contacts = page.locator('.conversation-list')
    await expectOverflow(contacts)
    const size = await viewportSize(contacts)
    const rail = page.locator('.conversation-sidebar .tm-scroll-rail')
    const thumb = rail.locator(':scope > div')
    await expect(thumb).toHaveCSS('width', '5px')
    await page.mouse.move(500, 80)
    await expect(rail).toHaveCSS('opacity', '0')
    await thumb.hover()
    await expect(rail).toHaveCSS('opacity', '1')
    const position = await thumb.boundingBox()
    if (!position) throw new Error('Missing overlay thumb')
    const start = await scrollTop(contacts)
    await page.mouse.down()
    await page.mouse.move(position.x + position.width / 2, position.y + 160, { steps: 8 })
    await page.mouse.up()
    await expect.poll(() => scrollTop(contacts)).toBeGreaterThan(start)
    await page.mouse.move(500, 80)
    await expect(rail).toHaveCSS('opacity', '0')
    expect(await viewportSize(contacts)).toEqual(size)
  } finally {
    await close()
  }
})
