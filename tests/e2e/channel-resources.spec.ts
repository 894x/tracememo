import { expect, test, type Locator } from '@playwright/test'
import { launchTestApp } from './support/electron'

test('自有资源同步采集，按价差比价，低价机会可忽略并恢复', async () => {
  test.slow()
  const fixture = await launchTestApp()
  const { page, app } = fixture
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  const tab = (name: string): Locator => page.getByRole('radio', { name, exact: true })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      ipcMain.removeHandler('db:getMessages')
      ipcMain.handle('db:getMessages', () =>
        [
          'MiniMax M4 官转6.5折，MiniMax M4自部署4折，GLM5.3 官转6折，GPT-5 8折',
          'MiniMax M4 官转8折',
          'MiniMax M4 官转7折'
        ].map((content, i) => ({
          content,
          id: String(i + 1),
          type: 'text',
          senderId: 'supplier' + i,
          name: '供应商' + (i + 1),
          createTime: Math.floor(Date.now() / 1000) - 10
        }))
      )
    })
    await button('渠道').click()
    await expect(button('退群监控')).toHaveCount(0)
    await tab('我的资源库').click()
    await button('新增资源').click()
    await page.getByLabel('模型名称', { exact: true }).fill('MiniMax M4')
    await expect(button('直连')).toHaveCount(0)
    await expect(button('代理')).toHaveCount(0)
    await button('号池').click()
    await expect(page.getByLabel('资源类型', { exact: true })).toHaveValue('号池')
    const editor = page.getByRole('dialog')
    await expect(editor).not.toContainText(/别名|档位|计价依据/)
    await expect(editor.locator('.resource-discount span')).toHaveText('折')
    const discount = page.getByLabel('拿货折扣')
    await discount.fill('78')
    await expect(button('保存资源')).toBeDisabled()
    await discount.fill('')
    await discount.pressSequentially('7.8')
    await expect(discount).toHaveValue('7.8')
    await page.getByLabel('供应商', { exact: true }).fill('采购甲')
    await page.getByLabel('供应商', { exact: true }).blur()
    await editor.screenshot({
      path: 'artifacts/channel-resource-editor.png',
      animations: 'disabled',
      caret: 'hide'
    })
    await button('官转').click()
    await button('保存资源').click()
    await expect(page.locator('.resource-table')).toContainText('7.8折')
    await expect(page.locator('.resource-table')).not.toContainText(/别名|档位|计价依据/)
    await page.locator('input[type=file][accept=".csv,.xlsx"]').setInputFiles({
      name: 'prices.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('模型名称,资源类型,拿货折扣,供应商\nMiniMax M4,自部署,6,采购乙')
    })
    await button('确认导入').click()
    await expect(page.locator('.resource-table')).toContainText('采购乙')
    await app.evaluate(({ BrowserWindow }, folder) => {
      BrowserWindow.getAllWindows()[0].webContents.session.once('will-download', (_, item) => {
        item.setSavePath(folder + '/catalog.xlsx')
      })
    }, fixture.userData)
    await button('XLSX').click()
    const xlsx = fixture.userData + '/catalog.xlsx'
    const { existsSync, readFileSync } = await import('node:fs')
    await expect.poll(() => existsSync(xlsx) && readFileSync(xlsx).length > 1000).toBe(true)
    await app.evaluate(({ BrowserWindow }, folder) => {
      BrowserWindow.getAllWindows()[0].webContents.session.once('will-download', (_, item) => {
        item.setSavePath(folder + '/template.xlsx')
      })
    }, fixture.userData)
    await button('下载模板').click()
    const template = fixture.userData + '/template.xlsx'
    await expect.poll(() => existsSync(template) && readFileSync(template).length > 1000).toBe(true)
    await page.locator('input[type=file][accept=".csv,.xlsx"]').setInputFiles(template)
    await expect(page.getByText('表格没有资源数据')).toBeVisible()
    await expect(page.locator('.resource-table tbody tr')).toHaveCount(2)
    await page.locator('input[type=file][accept=".csv,.xlsx"]').setInputFiles(xlsx)
    await expect(page.getByText(/新增 0 条，更新 2 条/)).toBeVisible()
    await button('确认导入').click()
    await button('采集规则').click()
    const allTypes = page.getByRole('switch', { name: '全部资源类型' })
    await allTypes.click()
    await expect(page.getByRole('checkbox', { name: '号池' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /^(直连|代理)$/ })).toHaveCount(0)
    await allTypes.click()
    await tab('仅采集指定模型').click()
    await page.getByRole('checkbox', { name: '同时采集资源库型号' }).click()
    await expect(page.getByRole('checkbox', { name: 'MiniMax M4' })).toBeChecked()
    await page.getByLabel('品牌或型号').fill('GPT-5')
    await page.locator('.cms-trigger').click()
    await page.getByText('产品测试群', { exact: true }).click()
    await button('完成').click()
    await button('保存并扫描').click()
    await tab('渠道比价').click()
    const rows = page.locator('.channel-entry')
    await expect(rows).toHaveCount(5)
    for (const [i, label] of ['低2折', '低1.3折', '低0.8折', '高0.2折', '无基准'].entries())
      await expect(rows.nth(i)).toContainText(label)
    await page.setViewportSize({ width: 980, height: 710 })
    await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'))
    await expect(page.locator('.comparisons')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.getByText('已保存采集规则', { exact: true })).toHaveCount(0)
    await page.screenshot({ path: 'artifacts/channel-compare-dark.png', animations: 'disabled' })
    await page.setViewportSize({ width: 1400, height: 840 })
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'))
    await page.screenshot({ path: 'artifacts/channel-compare.png', animations: 'disabled' })
    await page.getByRole('button', { name: /低价机会/ }).click()
    await expect(rows).toHaveCount(3)
    await button('忽略报价').click()
    await expect(rows).toHaveCount(2)
    await page.reload()
    await button('渠道').click()
    await tab('渠道比价').click()
    await expect(rows.last()).toContainText('已忽略')
    await rows.last().getByRole('button').click()
    await button('恢复报价').click()
    await expect(rows.first()).toContainText('低2折')
    await tab('我的资源库').click()
    await expect(page.locator('.resource-table tbody tr')).toHaveCount(2)
    await page.screenshot({ path: 'artifacts/channel-library.png', animations: 'disabled' })
    await button('编辑 MiniMax M4').first().click()
    await expect(discount).toHaveValue('7.8')
    await discount.fill('7.2')
    await button('保存资源').click()
    await tab('渠道比价').click()
    await expect(rows.nth(1)).toContainText('低0.7折')
    await button('生成推广').click()
    await expect(page.getByRole('dialog')).not.toContainText('采购甲')
    await page.keyboard.press('Escape')
    await rows.first().getByRole('button').click()
    await button('设为拿货价').click()
    await expect(page.getByLabel('拿货折扣')).toHaveValue('4')
    await button('保存资源').click()
    await expect(rows).toHaveCount(5)
    await expect(rows.filter({ hasText: '自部署' })).toContainText('持平')
    await button('设为拿货价').click()
    await expect(page.getByRole('dialog')).toContainText('编辑资源')
    await page.keyboard.press('Escape')
    await tab('我的资源库').click()
    await expect(page.locator('.resource-table tbody tr')).toHaveCount(3)
    await button('删除 MiniMax M4').last().click()
    await button('删除').click()
    await expect(page.locator('.resource-table tbody tr')).toHaveCount(2)
    await button('自动化').click()
    await expect(page.locator('.automation-rule-list')).toBeVisible()
    await expect(page.getByText('退群通知', { exact: true })).toHaveCount(0)
    await expect(page.getByText('微信内退群监控消息')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await fixture.close()
  }
})
