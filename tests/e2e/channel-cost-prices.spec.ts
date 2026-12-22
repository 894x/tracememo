import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { test, expect, type Locator } from '@playwright/test'
import { launchTestApp } from './support/electron'
test('按次和按秒拿货价独立保存，重载可核对，列表按相同计价比价', async () => {
  const f = await launchTestApp()
  const p = f.page
  const button = (name: string): Locator => p.getByRole('button', { name, exact: true })
  const radio = (name: string): Locator => p.getByRole('radio', { name, exact: true })
  try {
    await button('渠道').click()
    await radio('我的资源库').click()
    const target = resolve('artifacts/resource-pricing-template.xlsx')
    await f.app.evaluate(({ BrowserWindow }, file) => {
      BrowserWindow.getAllWindows()[0].webContents.session.once('will-download', (_, item) =>
        item.setSavePath(file)
      )
    }, target)
    await button('下载模板').click()
    await expect.poll(() => existsSync(target)).toBe(true)
    for (const [unit, value] of [
      ['按秒', '0.52'],
      ['按次', '12']
    ]) {
      await button('新增资源').click()
      await p.getByLabel('模型名称', { exact: true }).fill('Seedance 2.5')
      await button('官转').click()
      await radio(unit).click()
      await p.getByLabel('拿货单价').fill('0')
      await expect(button('保存资源')).toBeDisabled()
      await p.getByLabel('拿货单价').fill(value)
      await p.getByLabel('分辨率', { exact: true }).fill('720P')
      if (unit === '按秒')
        await p
          .getByRole('dialog')
          .screenshot({ path: 'artifacts/cost-per-second.png', animations: 'disabled' })
      await button('保存资源').click()
      await expect(p.getByRole('dialog')).toHaveCount(0)
      await expect(p.locator('.resource-table')).toContainText('¥' + value + '/' + unit.slice(1))
    }
    await p.reload()
    await button('渠道').click()
    await radio('我的资源库').click()
    await expect(p.locator('.resource-table')).toContainText('¥0.52/秒')
    await expect(p.locator('.resource-table')).toContainText('¥12/次')
    await button('编辑 Seedance 2.5').first().click()
    await expect(radio('按秒')).toBeChecked()
    await expect(p.getByLabel('拿货单价')).toHaveValue('0.52')
    await p.keyboard.press('Escape')
    await button('粘贴消息').click()
    await p.getByLabel('广告原文').fill('SD2.5 官转 720P ¥0.4/秒，按次 ¥10/次')
    await button('提取报价').click()
    await button('保存到报价库').click()
    await radio('渠道比价').click()
    await expect(p.locator('.channel-list')).toContainText('低0.12元/秒')
    await expect(p.locator('.channel-list')).toContainText('低2元/次')
  } finally {
    await f.close()
  }
})
