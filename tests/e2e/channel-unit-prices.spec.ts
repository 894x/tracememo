import { expect, test, type Locator } from '@playwright/test'
import { launchTestApp } from './support/electron'

test('延迟入库的按秒报价能自动补采，按条和按秒分别入库，重载与多次补采不重复', async () => {
  test.slow()
  const fixture = await launchTestApp()
  const { page, app } = fixture
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  try {
    await page.clock.install()
    await page.reload()
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      let phase = 0
      const now = Math.floor(Date.now() / 1000)
      ipcMain.on('fixture:late-price', (_, value) => {
        phase = value
      })
      ipcMain.removeHandler('db:getMessages')
      ipcMain.handle('db:getMessages', (_, id, from, to, opt) => {
        if (!opt?.channelAccountRoot || id !== 'group-regular-md5') return []
        const items = [
          {
            id: '1',
            type: '普通文本',
            content:
              'HappyWan：480P ¥0.12/秒 | 720P ¥0.26/秒 | 1080P ¥0.48/秒\nGPT6.3 Astra特惠倍率0.26\nSeedance 2.6 Flash：720P ¥0.11/秒，按条 ¥6/条\n可灵4.5：低至 ¥0.33/秒 1080p按条6/条\nMiniMax H3 768P ¥0.05/秒',
            createTime: now - 680
          },
          { id: '2', type: '图片', content: '[图片]', createTime: now - 90 },
          { id: '3', type: '文本', content: '求购 GPT-5 1折', createTime: now - 120 },
          { id: '4', type: '文本', content: '在吗', createTime: now - 100 },
          ...Array.from({ length: 106 }, (_, i) => ({
            id: 'extra-' + i,
            type: '文本',
            content: '你好',
            createTime: now - 110
          }))
        ]
        if (phase)
          items.push({
            id: '5',
            type: '普通文本',
            content: 'seedance2.5 满血API\n480p ' + (phase === 1 ? '0.4' : '0.35') + '/s',
            createTime: now - 300
          })
        return items
          .filter((m) => m.createTime >= from && m.createTime <= to)
          .map((m) => ({ ...m, senderId: 'fixture', name: '演示报价' }))
      })
    })
    await button('渠道').click()
    await button('采集规则').click()
    await page.locator('.cms-trigger').click()
    await page.getByRole('checkbox', { name: '产品测试群' }).click()
    await button('完成').click()
    await page.getByRole('radio', { name: '时刻监控' }).click()
    await page.getByRole('combobox', { name: '历史分段回查频率' }).click()
    await page.getByRole('option', { name: '15 分钟', exact: true }).click()
    await button('保存并开启监控').click()
    const rows = page.locator('.channel-entry')
    await expect(rows).toHaveCount(9)
    await app.evaluate(({ ipcMain }) => {
      ipcMain.emit('fixture:late-price', {}, 1)
    })
    await page.clock.fastForward(61000)
    await expect(rows).toHaveCount(10)
    await expect(rows.first()).toContainText('0.4/秒')
    await expect(button('设为拿货价')).toBeEnabled()
    await button('采集运行记录').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('近期读到的最新消息')
    await expect(dialog).toContainText('识别 10 条报价')
    await expect(dialog).toContainText('规则过滤 1')
    await expect(dialog).toContainText('非文字 1')
    await page.keyboard.press('Escape')
    await app.evaluate(({ ipcMain }) => {
      ipcMain.emit('fixture:late-price', {}, 2)
    })
    await button('立即补采').click()
    await expect(rows.first()).toContainText('0.35/秒')
    await expect(rows).toHaveCount(10)
    await page.reload()
    await button('渠道').click()
    await expect(page.locator('.channel-main footer [role=status]')).toContainText(
      '新增 0 条消息 · 更新 0 条消息'
    )
    await expect(rows).toHaveCount(10)
    await page.getByRole('combobox', { name: '筛选状态' }).click()
    await page.getByRole('option', { name: '按量单价' }).click()
    await expect(rows).toHaveCount(9)
    await button('核对报价').click()
    await expect(button('保存报价')).toBeEnabled()
    await page.keyboard.press('Escape')
    await page.screenshot({ path: 'artifacts/channels-unit-prices.png', animations: 'disabled' })
  } finally {
    await fixture.close()
  }
})
