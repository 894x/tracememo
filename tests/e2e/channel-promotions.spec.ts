import { expect, test, type Locator } from '@playwright/test'
import { launchTestApp } from './support/electron'

test('Windows 渠道推广按群保存，复制后等待人工确认，重复文案会提示', async () => {
  test.skip(process.platform !== 'win32')
  test.slow()
  const fixture = await launchTestApp()
  const { app, page } = fixture
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  const chooseGroups = async (): Promise<void> => {
    await button('生成推广').click()
    await expect(page.getByRole('radio', { name: '本地自动发送' })).toBeChecked()
    await page.getByLabel('确认本次报价').click()
    await page.locator('.cms-trigger').click()
    await page.getByText('产品测试群', { exact: true }).click()
    await page.getByText('折叠群聊样本', { exact: true }).click()
    await button('完成').click()
  }
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      ipcMain.removeHandler('api:copyText')
      let attempts = 0
      ipcMain.handle('api:copyText', (_, text: string) => ({
        success: ++attempts > 1 && text.includes('8.3折') && !text.includes('78折')
      }))
    })
    await button('渠道').click()
    await button('粘贴消息').click()
    await page.getByLabel('广告原文').fill('minimax m4 海外版官方资源78折')
    await button('提取报价').click()
    await button('保存到报价库').click()
    await chooseGroups()
    await button('仅存待办').click()
    const detail = page.locator('.channel-detail')
    await expect(page.locator('.channel-entry')).toHaveCount(2)
    await button('复制文案并切换到微信').click()
    await expect(detail).toContainText('文案复制失败')
    await button('复制文案并切换到微信').click()
    await expect(detail).toContainText('请手动切换到微信')
    await expect(detail).toContainText('待确认')
    await page.reload()
    await button('渠道').click()
    await button('推广任务 (2)').click()
    await page.locator('.channel-entry').filter({ hasText: '待确认' }).getByRole('button').click()
    await button('标记已发送').click()
    await button('确认已发送').click()
    await page.getByRole('radio', { name: '已发送 1' }).click()
    await expect(detail).toContainText('手动确认')
    await button('模型渠道').click()
    await chooseGroups()
    await expect(page.getByRole('dialog')).toContainText('已跳过 1 个群的重复待办')
    await button('仅存待办').click()
    await button('继续加入队列').click()
    await expect(page.locator('.channel-entry')).toHaveCount(2)
    await button('删除记录').click()
    await button('删除').click()
    await expect(page.locator('.channel-entry')).toHaveCount(1)
  } finally {
    await fixture.close()
  }
})

test('Windows 发布推广按群自动发送，虚拟列表的群名和复选框垂直居中', async () => {
  test.skip(process.platform !== 'win32')
  test.slow()
  const fixture = await launchTestApp({ largeContacts: 600 })
  const { app, page } = fixture
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      const received = new Set<string>()
      ipcMain.handle('wechat-desktop:publish', (_, request) => {
        if (
          !['group_regular@chatroom', 'group_folded@chatroom'].includes(request.username) ||
          !request.content.includes('8.3折') ||
          received.has(request.username)
        )
          return { state: 'failed' }
        received.add(request.username)
        return { state: 'sent' }
      })
    })
    await button('渠道').click()
    await button('粘贴消息').click()
    await page.getByLabel('广告原文').fill('minimax m4 海外版官方资源78折')
    await button('提取报价').click()
    await button('保存到报价库').click()
    await button('生成推广').click()
    await page.locator('.cms-trigger').click()
    await page.locator('.cms-row .cms-row-inner').first().waitFor()
    const offset = await page
      .locator('.cms-row-inner')
      .first()
      .evaluate((row) => {
        const checkbox = row.querySelector('[role=checkbox]')!.getBoundingClientRect()
        const label = row.querySelector('.cms-row-main')!.getBoundingClientRect()
        return Math.abs(checkbox.y + checkbox.height / 2 - label.y - label.height / 2)
      })
    expect(offset).toBeLessThan(2)
    await page.locator('.cms-search').fill('@chatroom')
    for (const name of ['产品测试群', '折叠群聊样本']) {
      await page.locator('.cms-search').fill(name)
      await page.getByText(name, { exact: true }).click()
    }
    await button('完成').click()
    await expect(button('发布推广 (2)')).toBeDisabled()
    await page.getByLabel('确认本次报价').click()
    await page.clock.install()
    await button('发布推广 (2)').click()
    await expect(button('立即暂停')).toBeVisible()
    await page.clock.fastForward(2100)
    await page.getByRole('radio', { name: '已发送 2' }).click()
    await expect(page.locator('.channel-entry')).toHaveCount(2)
    await expect(page.locator('.channel-detail')).toContainText('已匹配本群发出记录')
  } finally {
    await fixture.close()
  }
})
