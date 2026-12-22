import { test, expect, type Locator } from '@playwright/test'
import { readFileSync, existsSync } from 'node:fs'
import { launchTestApp } from './support/electron'
test('渠道工作台、试采、核价变更保护与按群重试', async () => {
  test.slow()
  const fixture = await launchTestApp()
  const { app, page } = fixture
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  const radio = (name: string): Locator => page.getByRole('radio', { name, exact: true })
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      let version = 0
      ipcMain.on('review:version', (_, n) => {
        version = n
      })
      ipcMain.removeHandler('db:getMessages')
      const now = Math.floor(Date.now() / 1000)
      ipcMain.handle('db:getMessages', (_, id, from, to, options) => {
        if (!options?.channelAccountRoot || id !== 'group-regular-md5') return []
        if (version === 2) throw new Error('模拟群聊不可用')
        const messages = [
          version ? 'MiniMax M4 自部署8折' : 'MiniMax M4 自部署4折，GPT-5 官转5折',
          '求购GPT-5 官转1折',
          'MiniMax M4 自部署5折'
        ]
        return messages
          .map((content, i) => ({
            id: String(i + 1),
            content,
            type: 'text',
            name: '测试发布者',
            senderId: 'test',
            createTime: now - 10 - i * 60
          }))
          .filter((m) => m.createTime >= from && m.createTime <= to)
      })
    })
    await button('工作台').click()
    await button('管理拿货成本').click()
    await button('新增资源').click()
    await page.getByLabel('模型名称', { exact: true }).fill('MiniMax M4')
    await button('自部署').click()
    await page.getByLabel('拿货折扣').fill('6')
    await button('保存资源').click()
    await button('采集规则').click()
    await page.getByLabel('品牌或型号').fill('GPT-5')
    await page.locator('.cms-trigger').click()
    await page.getByRole('checkbox', { name: '产品测试群' }).click()
    await button('完成').click()
    await page.getByText(/来源群分组/).click()
    await page.getByLabel('群分组名称').fill('国内渠道')
    await button('将已选群存为分组').click()
    await radio('时刻监控').click()
    await button('测试采集规则').click()
    await expect(page.locator('.channel-trial')).toContainText('命中排除词')
    await expect(page.locator('.channel-trial')).toContainText('命中 3 条报价')
    await button('保存并开启监控').click()
    await radio('渠道比价').click()
    const rows = page.locator('.channel-entry')
    await expect(rows).toHaveCount(2)
    await rows.first().getByRole('checkbox').click()
    await page.getByLabel('搜索报价').fill('GPT')
    await expect(page.locator('.channel-selected')).toContainText('筛选外 1 条')
    await button('清除隐藏项').click()
    await page.getByLabel('搜索报价').clear()
    await button('核对报价').click()
    await page.locator('#offer-verified').click()
    await button('保存报价').click()
    await button('生成推广').click()
    const content = page.getByLabel('对外文案')
    await expect(content).toHaveValue(/6.5折/)
    await page.getByLabel('定价方式').click()
    await page.getByRole('option', { name: '按已核实群价加价' }).click()
    await expect(content).toHaveValue(/4.5折/)
    await expect(button('复制文案')).toBeDisabled()
    await page.getByLabel('确认本次报价').click()
    await expect(button('复制文案')).toBeEnabled()
    await content.fill('手工文案')
    await button('微信发送设置').click()
    await button('渠道').click()
    await expect(content).toHaveValue('手工文案')
    await page.keyboard.press('Escape')
    await app.evaluate(({ ipcMain }) => {
      ipcMain.emit('review:version', {}, 1)
    })
    await button('立即补采').click()
    await expect(rows.filter({ hasText: 'MiniMax' })).toContainText('原文有变')
    await expect(rows.filter({ hasText: 'GPT' })).toContainText('来源失效')
    await expect(page.getByRole('button', { name: /低价机会/ })).toContainText('0')
    await button('生成推广').click()
    await expect(button('复制文案')).toBeDisabled()
    await expect(content).toHaveValue('')
    await page.keyboard.press('Escape')
    await button('核对报价').click()
    await button('使用新报价').click()
    await page.locator('#offer-verified').click()
    await button('保存报价').click()
    await expect(rows.filter({ hasText: 'MiniMax' })).toContainText('8折')
    await app.evaluate(({ ipcMain }) => {
      ipcMain.emit('review:version', {}, 2)
    })
    await button('立即补采').click()
    await expect(page.locator('.channel-monitor')).toContainText('采集异常')
    await button('采集运行记录').click()
    await expect(button('重试')).toBeVisible()
    await app.evaluate(({ ipcMain }) => {
      ipcMain.emit('review:version', {}, 1)
    })
    await button('重试').click()
    await expect(button('单独补采')).toBeVisible()
    await page.keyboard.press('Escape')
    await button('工作台').click()
    await expect(page.locator('.channel-chart svg')).toBeVisible()
    await expect(page.getByText('报价已保存', { exact: true })).toHaveCount(0)
    await page.screenshot({ path: 'artifacts/channel-desk.png', animations: 'disabled' })
    await button('查看全部报价').click()
    await button('采集规则').click()
    await page.getByText(/来源群分组/).click()
    await expect(page.getByText('国内渠道 · 1 群')).toBeVisible()
    await button('选用').click()
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 960, height: 640 })
    await page.screenshot({ path: 'artifacts/channel-stages-small.png', animations: 'disabled' })
    expect(errors).toEqual([])
  } finally {
    await fixture.close()
  }
})
test('批量编辑、模板保存、导出及恢复同一账号的完整备份', async () => {
  test.slow()
  const fixture = await launchTestApp()
  const { app, page } = fixture
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  try {
    await app.evaluate(({ BrowserWindow }, folder) => {
      const wc = BrowserWindow.getAllWindows()[0].webContents
      wc.setBackgroundThrottling(false)
      wc.session.once('will-download', (_, item) => item.setSavePath(folder + '/backup.json'))
    }, fixture.userData)
    await button('渠道').click()
    await button('粘贴消息').click()
    await page.getByLabel('广告原文').fill('GPT-5 官转6折，MiniMax M4 自部署4折')
    await button('提取报价').click()
    await button('保存到报价库').click()
    await button('核对报价').click()
    await page.getByLabel('报价', { exact: true }).fill('7.8')
    await button('保存报价').click()
    await expect(page.locator('.channel-detail')).toContainText('7.8折')
    await button('生成推广').click()
    await page.getByText(/管理模板/).click()
    await page.getByLabel('模板内容').fill('今日报价 {报价}')
    await button('保存为模板').click()
    await expect(page.getByLabel('对外文案')).toHaveValue(/今日报价.*8.3折/)
    await page.keyboard.press('Escape')
    await button('数据管理').click()
    await button('导出完整备份').click()
    const file = fixture.userData + '/backup.json'
    await expect
      .poll(() => existsSync(file) && readFileSync(file, 'utf8').includes('今日报价'))
      .toBe(true)
    await page.keyboard.press('Escape')
    const checks = page.locator('.channel-entry [role=checkbox]')
    await checks.first().click()
    await checks.last().click()
    await button('批量编辑').click()
    await page.getByRole('dialog').getByRole('checkbox').click()
    await button('应用批量修改').click()
    await expect(page.locator('.channel-entry').filter({ hasText: '已忽略' })).toHaveCount(2)
    await button('数据管理').click()
    await page.getByLabel('选择渠道备份').setInputFiles(file)
    await button('确认替换').click()
    await expect(page.locator('.channel-entry').filter({ hasText: '已忽略' })).toHaveCount(0)
    await page.reload()
    await button('渠道').click()
    await expect(page.locator('.channel-entry')).toHaveCount(2)
    await expect(page.locator('.channel-market')).toContainText('7.8折')
  } finally {
    await fixture.close()
  }
})

test('大量消息后台解析、列配置记忆与工作台启动项', async () => {
  const fixture = await launchTestApp()
  const { page, app } = fixture
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      ipcMain.removeHandler('db:getMessages')
      ipcMain.handle('db:getMessages', (_, id, from, to, options) =>
        !options?.channelAccountRoot || !id || from > to
          ? []
          : Array.from({ length: 120 }, (_, i) => ({
              id: 'a' + i,
              type: 'text',
              senderId: 't' + i,
              name: '样例' + i,
              content: 'MiniMax M4 自部署' + ((i % 9) + 1) + '折',
              createTime: to - i
            }))
      )
    })
    const workers: string[] = []
    page.on('worker', (worker) => workers.push(worker.url()))
    await button('渠道').click()
    await button('采集规则').click()
    await page.locator('.cms-trigger').click()
    await page.getByRole('checkbox', { name: '产品测试群' }).click()
    await button('完成').click()
    await button('保存并扫描').click()
    await expect(page.locator('.channel-main footer')).toContainText('共 120 条报价')
    expect(workers.some((url) => url.includes('quoteWorker'))).toBe(true)
    await button('显示更多').click()
    await expect(page.locator('.channel-entry')).toHaveCount(120)
    await button('列和筛选').click()
    await page.getByRole('checkbox', { name: '我的成本' }).click()
    await page.keyboard.press('Escape')
    await button('群内报价').click()
    await expect(page.locator('.channel-entry').first()).toContainText('1折')
    await button('更多与自定义导航').click()
    await page.getByRole('menuitem', { name: '工作台' }).click()
    await page.reload()
    await expect(page.locator('.channel-desk')).toBeVisible()
    await button('渠道').click()
    await expect(page.locator('.market-head')).toContainText('我的成本')
    await expect(page.locator('.channel-entry').first()).toContainText('1折')
    await button('收起详情').click()
    await expect(page.locator('.channel-detail')).toHaveCount(0)
  } finally {
    await fixture.close()
  }
})
