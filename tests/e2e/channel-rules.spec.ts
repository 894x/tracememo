import { expect, test, type Locator, type Page } from '@playwright/test'
import { launchTestApp } from './support/electron'

function controls(page: Page): {
  button: (name: string) => Locator
  open: Locator
  save: Locator
  scan: Locator
  dialog: Locator
  scope: Locator
  custom: Locator
  include: Locator
  exclude: Locator
  auto: Locator
  all: Locator
  pool: Locator
  week: Locator
  group: Locator
  groups: Locator
} {
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  return {
    button,
    open: button('采集规则'),
    save: button('保存规则'),
    scan: button('保存并扫描'),
    dialog: page.getByRole('dialog', { name: '采集规则' }),
    scope: page.getByRole('radio', { name: '仅采集指定模型' }),
    custom: page.getByLabel('品牌或型号'),
    include: page.getByLabel('消息包含任一词'),
    exclude: page.getByLabel('排除含任一词'),
    auto: page.getByRole('switch', { name: '自动采集' }),
    all: page.getByRole('switch', { name: '全部资源类型' }),
    pool: page.getByRole('checkbox', { name: '号池' }),
    week: page.getByRole('radio', { name: '近 7 天' }),
    group: page.getByRole('checkbox', { name: '产品测试群' }),
    groups: page.locator('.cms-trigger')
  }
}

test('采集规则可修改、单独保存，重启后按已保存的范围和筛选条件扫描', async () => {
  test.slow()
  const fixture = await launchTestApp()
  try {
    const { page } = fixture
    const ui = controls(page)
    await page.setViewportSize({ width: 960, height: 640 })
    await ui.button('渠道').click()
    await ui.open.click()
    await expect(ui.save).toBeInViewport({ ratio: 1 })
    await ui.groups.click()
    await expect(ui.save).toBeInViewport({ ratio: 1 })
    await ui.group.click()
    await ui.button('完成').click()
    await ui.scope.click()
    await expect(ui.save).toBeDisabled()
    await expect(ui.dialog.getByRole('alert')).toContainText('品牌或型号')
    await ui.custom.fill('GPT-5')
    await expect(ui.dialog.getByText(/补充模型名称/)).toHaveCount(0)
    await ui.include.fill('现货')
    await ui.exclude.fill('求购')
    await ui.all.click()
    await expect(ui.save).toBeDisabled()
    await expect(ui.dialog.getByRole('alert')).toContainText('资源类型')
    await ui.dialog.getByText('号池', { exact: true }).click()
    await expect(ui.pool).toBeChecked()
    await ui.week.click()
    await ui.dialog.screenshot({ path: 'artifacts/channel-rule-small.png', animations: 'disabled' })
    await ui.save.click()
    await expect(ui.dialog).toHaveCount(0)
    await fixture.app.close()
    const second = await launchTestApp({ userData: fixture.userData })
    try {
      await second.app.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler('db:getMessages')
        ipcMain.handle('db:getMessages', (_, _id, from, to) => {
          if (to - from !== 7 * 86400) return []
          return [
            'GPT-5 号池5折 现货',
            'GPT-5 官转6折 现货',
            'GPT-5 号池4折 求购现货',
            'GPT-5 号池3折'
          ].map((content, i) => ({
            id: String(i + 1),
            type: 'text',
            senderId: 'sender' + i,
            content,
            createTime: to - 3600
          }))
        })
      })
      const next = controls(second.page)
      await next.button('渠道').click()
      await expect(next.button('扫描近 7 天')).toBeVisible()
      await next.open.click()
      await expect(next.scope).toBeChecked()
      await expect(next.custom).toHaveValue('GPT-5')
      await expect(next.include).toHaveValue('现货')
      await expect(next.exclude).toHaveValue('求购')
      await expect(next.pool).toBeChecked()
      await expect(next.groups).toContainText('已选 1 个群聊')
      await expect(next.week).toBeChecked({ timeout: 1500 })
      await next.dialog.screenshot({
        path: 'artifacts/channel-rule-edit.png',
        animations: 'disabled'
      })
      await next.groups.click()
      await next.button('仅已选').click()
      await expect(next.group).toBeChecked()
      await next.group.click()
      await expect(next.scan).toBeDisabled()
      await next.button('全部').click()
      await next.group.click()
      await next.button('完成').click()
      await next.custom.fill('GPT-5，GLM 5.3')
      await next.scan.click()
      await expect(next.dialog).toHaveCount(0)
      await expect(second.page.locator('.channel-entry')).toHaveCount(1)
      await expect(second.page.locator('.channel-entry')).toContainText('5折')
      await next.open.click()
      await expect(next.custom).toHaveValue('GPT-5，GLM 5.3')
      await expect(next.week).toBeChecked()
    } finally {
      await second.close()
    }
  } finally {
    await fixture.close()
  }
})

test('自动采集中仍可打开规则并按新规则重新扫描', async () => {
  const fixture = await launchTestApp()
  const { page, app } = fixture
  const ui = controls(page)
  try {
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('db:getMessages')
      ipcMain.handle('db:getMessages', (_, _id, from, to) => {
        if (to - from < 3600) {
          return new Promise((resolve) => {
            ipcMain.once('test:release-scan', () =>
              resolve([{ id: '21', type: 'text', content: 'GLM 5.3 官转4折', createTime: to - 10 }])
            )
          })
        }
        ipcMain.emit('test:release-scan')
        return [{ id: '22', type: 'text', content: 'GPT-5 号池6折', createTime: to - 3600 }]
      })
    })
    await ui.button('渠道').click()
    await ui.open.click()
    await ui.dialog.getByText('自动采集新消息', { exact: true }).click()
    await expect(ui.save).toBeDisabled()
    await expect(ui.dialog.getByRole('alert')).toContainText('选择来源群聊')
    await ui.groups.click()
    await ui.group.click()
    await ui.button('完成').click()
    await ui.scope.click()
    await ui.custom.fill('GLM 5.3')
    await ui.save.click()
    await expect(page.getByText(/正在采集 1/)).toBeVisible()
    await expect(ui.open).toBeEnabled({ timeout: 1500 })
    await ui.open.click()
    await expect(ui.auto).toBeChecked()
    await ui.auto.click()
    await ui.custom.fill('GPT-5')
    await ui.scan.click()
    await expect(page.locator('.channel-entry')).toContainText('6折')
    await expect(page.locator('.channel-entry')).toHaveCount(1)
    await ui.open.click()
    await expect(ui.auto).not.toBeChecked()
    await expect(ui.custom).toHaveValue('GPT-5')
  } finally {
    await fixture.close()
  }
})

test('资源库型号可取消勾选，写入失败后保留修改并可重新保存', async () => {
  const fixture = await launchTestApp()
  const { page } = fixture
  const ui = controls(page)
  try {
    await page.setViewportSize({ width: 1024, height: 768 })
    await ui.button('渠道').click()
    await page.getByRole('radio', { name: '我的资源库' }).click()
    await ui.button('新增资源').click()
    await page.getByLabel('模型名称', { exact: true }).fill('MiniMax M4')
    await ui.button('号池').click()
    await page.getByLabel('拿货折扣').fill('7.8')
    await ui.button('保存资源').click()
    await ui.open.click()
    await ui.scope.click()
    await ui.dialog.getByRole('checkbox', { name: '同时采集资源库型号' }).click()
    const tracked = ui.dialog.getByRole('checkbox', { name: 'MiniMax M4' })
    await expect(tracked).toBeChecked()
    await ui.dialog.getByText('MiniMax M4', { exact: true }).click()
    await expect(tracked).not.toBeChecked()
    await expect(ui.save).toBeDisabled()
    await ui.custom.fill('GPT-5')
    await expect(ui.save).toBeEnabled()
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (value, key) {
        const request = original.call(this, value, key)
        if (this.name === 'settings' && key === 'rule') {
          IDBObjectStore.prototype.put = original
          this.transaction.abort()
        }
        return request
      }
    })
    await ui.save.click()
    await expect(ui.dialog.getByRole('alert')).toContainText('本地写入失败')
    await expect(ui.custom).toHaveValue('GPT-5')
    await expect(tracked).not.toBeChecked()
    await ui.save.click()
    await expect(ui.dialog).toHaveCount(0)
    await page.reload()
    await ui.button('渠道').click()
    await ui.open.click()
    await expect(ui.custom).toHaveValue('GPT-5')
    await expect(tracked).not.toBeChecked()
    await tracked.click()
    await ui.custom.clear()
    await ui.save.click()
    await ui.open.click()
    await expect(tracked).toBeChecked()
    await expect(ui.custom).toHaveValue('')
  } finally {
    await fixture.close()
  }
})

test('时刻监控只补采所选群，收到变动后更新报价，重载恢复且可停止', async () => {
  test.slow()
  const fixture = await launchTestApp()
  const { app, page } = fixture
  const ui = controls(page)
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]
      window.webContents.setBackgroundThrottling(false)
      let changed = false
      const now = Math.floor(Date.now() / 1000)
      ipcMain.on('test:change-price', () => {
        changed = true
        window.webContents.send('wcdb-change', {
          type: 'update',
          json: JSON.stringify({ table: 'Msg_group', action: 'UPDATE' })
        })
      })
      ipcMain.removeHandler('db:getMessages')
      ipcMain.handle('db:getMessages', (_, id, from, to, options) => {
        if (!options?.channelAccountRoot) return []
        if (id !== 'group-regular-md5') throw Error('不应读取未选群聊')
        const messages = [
          { id: '1', content: changed ? 'GPT-5 官转6折' : 'GPT-5 官转8折', createTime: now - 10 },
          { id: '2', content: 'GLM 5.3 官转5折', createTime: now - 2 * 86400 },
          { id: '3', content: 'Seedance 2.0 号池2折', createTime: now - 9 * 86400 }
        ]
        if (changed) messages.push({ id: '4', content: 'Kimi 3.1 号池4折', createTime: now - 2 })
        return messages
          .filter((m) => m.createTime >= from && m.createTime <= to)
          .map((m) => ({ ...m, type: 'text', senderId: 'seller' }))
      })
    })
    await ui.button('渠道').click()
    await ui.open.click()
    const continuous = page.getByRole('radio', { name: '时刻监控' })
    await continuous.click()
    await expect(ui.button('保存并开启监控')).toBeDisabled()
    await ui.groups.click()
    await ui.group.click()
    await ui.button('完成').click()
    const range = page.getByRole('combobox', { name: '监控补采范围' })
    await expect(range).toContainText('近 24 小时')
    await range.click()
    await page.getByRole('option', { name: '近 7 天' }).click()
    await ui.dialog.screenshot({ path: 'artifacts/channel-continuous.png', animations: 'disabled' })
    await ui.button('保存并开启监控').click()
    await expect(page.locator('.channel-monitor')).toContainText('时刻监控中 · 1 群')
    const rows = page.locator('.channel-entry')
    const status = page.locator('.channel-main footer [role=status]')
    await expect(status).toContainText('新增 2 条消息')
    await expect(rows).toHaveCount(2)
    await expect(rows.filter({ hasText: 'GPT' })).toContainText('8折')
    await app.evaluate(({ ipcMain }) => {
      ipcMain.emit('test:change-price')
    })
    await expect(status).toContainText('新增 1 条消息 · 更新 1 条消息')
    await expect(rows).toHaveCount(3)
    await expect(rows.filter({ hasText: 'GPT' })).toContainText('6折')
    await ui.button('立即补采').click()
    await expect(status).toContainText('新增 0 条消息 · 更新 0 条消息')
    await page.reload()
    await ui.button('渠道').click()
    await expect(page.locator('.channel-monitor')).toContainText('时刻监控中')
    await expect(status).toContainText('新增 0 条消息 · 更新 0 条消息')
    await expect(rows).toHaveCount(3)
    await ui.open.click()
    await expect(continuous).toBeChecked()
    await expect(range).toContainText('近 7 天')
    await page.keyboard.press('Escape')
    await ui.button('停止监控').click()
    await expect(page.locator('.channel-monitor')).toContainText('自动采集已关闭')
    await page.reload()
    await ui.button('渠道').click()
    await expect(page.locator('.channel-monitor')).toContainText('自动采集已关闭')
    await expect(rows).toHaveCount(3)
  } finally {
    await fixture.close()
  }
})

test('时刻监控在没有变更通知时定时回查，单群失败不推进该群进度', async () => {
  const fixture = await launchTestApp()
  const { page, app } = fixture
  const ui = controls(page)
  try {
    await page.clock.install()
    await page.reload()
    await app.evaluate(({ ipcMain }) => {
      const now = Math.floor(Date.now() / 1000)
      let fail = true
      let late = false
      ipcMain.removeHandler('db:getMessages')
      ipcMain.on('test:late', () => {
        late = true
      })
      ipcMain.handle('db:getMessages', (_, id, from, to, options) => {
        if (!options?.channelAccountRoot) return []
        const folded = id === 'group-folded-md5'
        if (folded && fail) {
          fail = false
          throw new Error('模拟单群暂时断开')
        }
        const messages = folded
          ? [{ id: '1', content: 'GLM 5.3 号池4折', createTime: now - 5 * 3600 }]
          : [{ id: '1', content: late ? 'GPT-5 官转6折' : 'GPT-5 官转7折', createTime: now - 1800 }]
        return messages
          .filter((m) => m.createTime >= from && m.createTime <= to)
          .map((m) => ({ ...m, type: 'text', senderId: 'seller' }))
      })
    })
    await ui.button('渠道').click()
    await ui.open.click()
    await ui.groups.click()
    await ui.group.click()
    await page.getByRole('checkbox', { name: '折叠群聊样本' }).click()
    await ui.button('完成').click()
    await page.getByRole('radio', { name: '时刻监控' }).click()
    await ui.button('保存并开启监控').click()
    const status = page.locator('.channel-main footer [role=status]')
    await expect(status).toContainText('1 个群读取失败')
    await expect(page.locator('.channel-entry')).toContainText('7折')
    await app.evaluate(({ ipcMain }) => {
      ipcMain.emit('test:late')
    })
    await page.clock.fastForward(61000)
    await expect(status).toContainText('新增 1 条消息 · 更新 1 条消息')
    await expect(page.locator('.channel-entry')).toHaveCount(2)
    await expect(page.locator('.channel-entry').filter({ hasText: 'GPT' })).toContainText('6折')
    await expect(page.locator('.channel-entry').filter({ hasText: 'GLM' })).toContainText('4折')
  } finally {
    await fixture.close()
  }
})

test('单框按品牌及缩写采集，切换全部后可筛选重点关注并补回其他报价', async () => {
  test.slow()
  const fixture = await launchTestApp()
  const { app, page } = fixture
  const ui = controls(page)
  const rows = page.locator('.channel-entry')
  const all = page.getByRole('radio', { name: '全部可识别模型' })
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      ipcMain.removeHandler('db:getMessages')
      const time = Math.floor(Date.now() / 1000) - 10
      ipcMain.handle('db:getMessages', (_, id, _from, _to, options) =>
        id !== 'group-regular-md5' || !options?.channelAccountRoot
          ? []
          : [
              'DeepSeek-V3.2 官转6折，DS-R1 自部署5折，KimiK2.5 号池4折',
              'Seedance 2.5 Pro 自部署7折，sd2.5 官转3折，Seedance 2.0 自部署8折',
              'GLM 5.3 官转7折'
            ].map((content, i) => ({
              id: 'r' + i,
              content,
              type: 'text',
              senderId: 'seller',
              name: '演示发布者',
              createTime: time - i
            }))
      )
    })
    await page.setViewportSize({ width: 1280, height: 850 })
    await ui.button('渠道').click()
    await ui.open.click()
    await expect(all).toBeChecked()
    await expect(ui.dialog.locator('.model-scope input')).toHaveCount(1)
    await ui.groups.click()
    await ui.group.click()
    await ui.button('完成').click()
    await ui.scope.click()
    await ui.custom.fill('DeepSeek，Kimi，sd2.5')
    await expect(ui.dialog.locator('.model-preview')).toContainText('Seedance 2.5')
    await expect(ui.dialog.locator('.model-preview')).toContainText('DeepSeek 全系列')
    await ui.custom.blur()
    await ui.dialog.screenshot({
      path: 'artifacts/channel-model-scope.png',
      animations: 'disabled'
    })
    await ui.button('测试采集规则').click()
    await expect(page.locator('.channel-trial')).toContainText('命中 5 条报价')
    await ui.scan.click()
    await expect(rows).toHaveCount(5)
    await expect(rows.filter({ hasText: 'DeepSeek' })).toHaveCount(2)
    await expect(rows.filter({ hasText: 'Seedance' })).toHaveCount(2)
    await page.reload()
    await ui.button('渠道').click()
    await ui.open.click()
    await expect(ui.scope).toBeChecked()
    await expect(ui.custom).toHaveValue('DeepSeek，Kimi，sd2.5')
    await all.click()
    await ui.scan.click()
    await expect(rows).toHaveCount(7)
    await expect(page.locator('.model-star')).toHaveCount(5)
    await page.getByRole('combobox', { name: '筛选状态' }).click()
    await page.getByRole('option', { name: '重点关注' }).click()
    await expect(rows).toHaveCount(5)
    await page.getByLabel('搜索报价').fill('sd2.5')
    await expect(rows).toHaveCount(2)
    await expect(rows.first()).toContainText('Seedance 2.5')
  } finally {
    await fixture.close()
  }
})
