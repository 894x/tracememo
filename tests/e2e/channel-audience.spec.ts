import { expect, test, type Locator } from '@playwright/test'
import { launchTestApp } from './support/electron'
test('百人混合分组、临时排除、重载与逐会话确认', async () => {
  test.slow()
  const fixture = await launchTestApp({ largeContacts: 1500 })
  const { app, page } = fixture
  const btn = (name: string): Locator => page.getByRole('button', { name, exact: true })
  const radio = (name: string): Locator => page.getByRole('radio', { name, exact: true })
  const user = (name: string): Locator => page.getByRole('checkbox', { name, exact: true })
  const search = page.getByRole('searchbox', { name: '搜索联系人、备注、群名或微信号' })
  const image = async (name: string): Promise<void> => {
    await page.screenshot({ path: 'artifacts/promotion-' + name + '.png', animations: 'disabled' })
  }
  const resize = async (w: number, h: number): Promise<void> => {
    await app.evaluate(
      ({ BrowserWindow }, [width, height]) => {
        const win = BrowserWindow.getAllWindows()[0]
        win.setMinimumSize(800, 540)
        win.setContentSize(width, height)
      },
      [w, h]
    )
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(w)
  }
  const fits = async (): Promise<void> => {
    await expect
      .poll(() =>
        page
          .locator('.pr-pane:visible,.pr-modal:visible')
          .evaluateAll((els) =>
            els
              .filter(
                (e) =>
                  e.scrollWidth > e.clientWidth + 2 ||
                  e.scrollHeight > e.clientHeight + 2 ||
                  e.getBoundingClientRect().bottom > innerHeight + 1
              )
              .map((e) => e.className)
          )
      )
      .toEqual([])
  }
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      const calls: string[] = []
      ipcMain.handle('wechat-desktop:publish', (_, r) => {
        calls.push(r.recipientType + ':' + r.username)
        if (r.content !== '视频模型开放试用，欢迎咨询。' || r.mode !== 'assisted')
          return { state: 'failed' }
        return { state: calls.length === 2 ? 'uncertain' : 'sent' }
      })
      ipcMain.on('fixture:calls', (e) => {
        e.returnValue = calls
      })
    })
    await btn('推广').click()
    await page.getByLabel('推广文案', { exact: true }).fill('视频模型开放试用，欢迎咨询。')
    await btn('存为模板').click()
    await expect(btn('已存为模板')).toBeDisabled()
    await page.keyboard.press('Escape')
    await radio('分组管理').click()
    await page.getByLabel('分组名称').fill('视频模型客户')
    await search.fill('性能样本 1')
    await btn('全选结果').click()
    await search.fill('产品测试群')
    await user('产品测试群').click()
    await search.clear()
    await expect(page.getByText('组内成员 · 490')).toBeVisible()
    await resize(960, 640)
    await image('members')
    await fits()
    const viewport = page.getByRole('region', { name: '组内成员' })
    await viewport.evaluate((e) => (e.scrollTop = e.scrollHeight))
    await expect(viewport.getByText('产品测试群', { exact: true })).toBeVisible()
    await page.getByLabel('搜索组内成员').fill('性能样本 1499')
    await expect(viewport.getByText('性能样本 1499', { exact: true })).toBeVisible()
    await page.getByLabel('搜索组内成员').clear()
    await btn('保存分组').click()
    await btn('用此分组推广').click()
    await expect(btn('预览并确认 (490)')).toBeEnabled()
    await radio('已选').click()
    await image('compact')
    await fits()
    expect(await page.locator('.pr-compose .pr-row').count()).toBeLessThan(40)
    await search.fill('性能样本 1499')
    await user('性能样本 1499').click()
    await search.clear()
    await expect(btn('预览并确认 (489)')).toBeEnabled()
    await page.reload()
    await btn('推广').click()
    await btn('预览并确认 (489)').click()
    await image('review')
    await fits()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('radio', { name: '群聊' }).click()
    await expect(dialog.getByText('产品测试群', { exact: true })).toBeVisible()
    await btn('返回修改').click()
    await resize(1440, 900)
    await image('compose')
    await resize(1024, 768)
    await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'))
    await page.getByLabel('推广文案', { exact: true }).fill('模型报价'.repeat(500))
    await expect(btn('预览并确认 (489)')).toBeEnabled()
    await image('dark')
    await fits()
    await page.getByLabel('推广文案', { exact: true }).fill('模型报价'.repeat(501))
    await expect(btn('预览并确认 (489)')).toBeDisabled()
    await page.getByLabel('推广文案', { exact: true }).fill('视频模型开放试用，欢迎咨询。')
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'))
    await fits()
    await btn('清空已选').click()
    await radio('全部').click()
    await search.fill('性能样本 1499')
    await user('性能样本 1499').click()
    await search.fill('产品测试群')
    await user('产品测试群').click()
    await search.fill('折叠群聊样本')
    await user('折叠群聊样本').click()
    await btn('预览并确认 (3)').click()
    await page.clock.install()
    await btn('确认发送 (3)').click()
    await expect(btn('立即暂停')).toBeVisible()
    await page.clock.fastForward(2100)
    await expect(page.getByText(/请先在微信核对发送结果/)).toBeVisible()
    await expect(page.getByText('已发送 1 / 3', { exact: true })).toBeVisible()
    await expect(btn('发送本批剩余 (1)')).toBeDisabled()
    await resize(960, 640)
    await image('batches')
    await fits()
    await btn('已发送').click()
    await btn('确认已发送').click()
    await btn('发送本批剩余 (1)').click()
    await btn('确认发送').click()
    // Manual verification may already have taken longer than the short interval.
    await expect(page.getByText('已发送 3 / 3', { exact: true })).toBeVisible()
    await radio('发送管理').click()
    await expect(page.getByText('今日已尝试 3 / 30')).toBeVisible()
    await expect(page.getByText('人工核对', { exact: true })).toBeVisible()
    await image('delivery')
    await fits()
    const calls = await app.evaluate(({ ipcMain }) => {
      const event = { returnValue: [] as string[] }
      ipcMain.emit('fixture:calls', event)
      return event.returnValue
    })
    expect(calls.sort()).toEqual([
      'group:group_folded@chatroom',
      'group:group_regular@chatroom',
      'user:fixture_1499'
    ])
  } catch (err) {
    await image('error')
    throw err
  } finally {
    await fixture.close()
  }
})

test('多个分组重叠、编辑及删除，草稿和模板分离，外部接口保留好友和群聊类型', async () => {
  test.slow()
  const f = await launchTestApp()
  const { page, app } = f
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  const radio = (name: string): Locator => page.getByRole('radio', { name, exact: true })
  const members = page.getByRole('region', { name: '微信通讯录' })
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      const rows = [
        { md5: 'g', m_nsUsrName: 'demo@chatroom', m_nsNickName: '演示群', type: 'group' },
        {
          md5: 'c',
          m_nsUsrName: 'wxid_demo',
          m_nsNickName: '演示好友',
          remark: '联系人备注',
          type: 'user'
        }
      ]
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      ipcMain.removeHandler('db:getBootstrapCache')
      ipcMain.handle('db:getBootstrapCache', () => null)
      ipcMain.removeHandler('db:getContacts')
      ipcMain.handle('db:getContacts', () => rows)
      const received = new Set()
      ipcMain.handle('wechat-desktop:publish', (_, r) => {
        const item = rows.find(
          (row) =>
            r.groupId === row.md5 && r.recipientType === row.type && r.username === row.m_nsUsrName
        )
        if (!item || received.has(r.username) || r.mode !== 'external' || r.content !== '试用文案')
          return { state: 'failed' }
        received.add(r.username)
        return { state: 'sent' }
      })
    })
    await page.reload()
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0]
      w.setMinimumSize(800, 540)
      w.setContentSize(960, 640)
    })
    await button('推广').click()
    await page.getByLabel('推广文案', { exact: true }).fill('试用文案')
    await button('存为模板').click()
    await radio('分组管理').click()
    for (let i = 0; i < 6; i++) {
      if (i) await button('新建分组').click()
      await page.getByLabel('分组名称').fill('混合分组' + i)
      await expect(members.getByText('联系人备注')).toBeVisible()
      await button('全选结果').click()
      await button('保存分组').click()
      await expect(page.getByText('分组已保存')).toBeVisible()
    }
    await radio('新建推广').click()
    const pick = (n: number): Locator =>
      page.getByRole('button', { name: new RegExp('混合分组' + n) })
    await pick(0).click()
    await pick(5).click()
    await expect(page.getByText(/合并重复 2/)).toBeVisible()
    await expect(button('预览并确认 (2)')).toBeEnabled()
    await page.screenshot({ path: 'artifacts/promotion-many.png', animations: 'disabled' })
    await radio('分组管理').click()
    await button('移出 演示群').click()
    await button('保存分组').click()
    await expect(page.getByText('分组已保存')).toBeVisible()
    await button('删除').click()
    await button('删除分组').click()
    await radio('新建推广').click()
    await expect(page.getByText(/合并重复 0/)).toBeVisible()
    await radio('外部发送接口').click()
    await button('仅存待办').click()
    await button('发送本批剩余 (2)').click()
    await page.clock.install()
    await button('确认发送').click()
    await expect(button('立即暂停')).toBeVisible()
    await button('立即暂停').click()
    await page.clock.fastForward(2100)
    await expect(page.getByText('已发送 1 / 2', { exact: true })).toBeVisible()
    await button('发送本批剩余 (1)').click()
    await button('确认发送').click()
    await expect(page.getByText('已发送 2 / 2', { exact: true })).toBeVisible()
    await radio('新建推广').click()
    await button('常用模板').click()
    await button('试用文案').click()
    await expect(page.getByLabel('推广文案', { exact: true })).toHaveValue('试用文案')
    await expect(button('预览并确认 (0)')).toBeDisabled()
  } catch (e) {
    await page.screenshot({ path: 'artifacts/promotion-group-error.png' })
    throw e
  } finally {
    await f.close()
  }
})

test('渠道核价可带入推广，覆盖已有草稿需确认，文案变化后重新核价', async () => {
  const f = await launchTestApp()
  const { page } = f
  const btn = (name: string): Locator => page.getByRole('button', { name, exact: true })
  try {
    await btn('推广').click()
    await page.getByLabel('推广文案', { exact: true }).fill('自定义草稿')
    await page.getByRole('checkbox', { name: '产品测试群', exact: true }).click()
    await page.getByRole('radio', { name: '引用渠道报价' }).click()
    await btn('粘贴消息').click()
    await page.getByLabel('广告原文').fill('minimax m4 海外版官方资源78折')
    await btn('提取报价').click()
    await btn('保存到报价库').click()
    await btn('生成推广').click()
    await page.getByLabel('确认本次报价').click()
    await btn('转到推广页选好友和分组').click()
    await btn('替换草稿').click()
    await expect(page.getByLabel('推广文案', { exact: true })).toHaveValue(/8.3折/)
    await expect(btn('仅存待办')).toBeDisabled()
    const ack = page.getByRole('checkbox', { name: '我已核对本次引用的报价和文案' })
    await ack.click()
    await expect(btn('仅存待办')).toBeEnabled()
    await page.getByLabel('推广文案', { exact: true }).fill('实际报价 8.5折')
    await expect(btn('仅存待办')).toBeDisabled()
    await ack.click()
    await btn('仅存待办').click()
    await expect(btn('发送本批剩余 (1)')).toBeEnabled()
    await expect(page.getByText('实际报价 8.5折', { exact: true }).first()).toBeVisible()
  } finally {
    await f.close()
  }
})

test('混合名单一次确认，默认间隔两秒，十个会话后自动休息三分钟并继续', async () => {
  const f = await launchTestApp({ largeContacts: 13 })
  const { page, app } = f
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      ipcMain.handle('wechat-desktop:publish', () => ({ state: 'sent' }))
    })
    await button('推广').click()
    await page.getByRole('radio', { name: '发送管理' }).click()
    await expect(page.getByLabel('发送间隔（秒）')).toHaveValue('2')
    await expect(page.getByLabel('每轮会话数')).toHaveValue('10')
    await expect(page.getByLabel('轮间休息（分钟）')).toHaveValue('3')
    await page.screenshot({
      path: 'artifacts/promotion-round-settings.png',
      animations: 'disabled'
    })
    await page.getByRole('radio', { name: '新建推广' }).click()
    await page.getByLabel('推广文案', { exact: true }).fill('已订阅的更新通知')
    await page.getByRole('searchbox', { name: '搜索联系人、备注、群名或微信号' }).fill('性能样本')
    await button('全选结果').click()
    await expect(button('预览并确认 (10)')).toBeEnabled()
    await page.getByRole('searchbox', { name: '搜索联系人、备注、群名或微信号' }).fill('产品测试群')
    await page.getByRole('checkbox', { name: '产品测试群', exact: true }).click()
    await button('预览并确认 (11)').click()
    await page.clock.install({ time: new Date(2026, 10, 1, 12, 0, 0) })
    await button('确认发送 (11)').click()
    for (let n = 1; n <= 9; n++) {
      await expect(page.getByText('已发送 ' + n + ' / 11', { exact: true })).toBeVisible()
      await expect(page.getByText(/^等待 \d+ 秒 ·/)).toBeVisible()
      await page.clock.fastForward(2100)
    }
    await expect(page.getByText('已发送 10 / 11', { exact: true })).toBeVisible()
    await expect(page.getByText(/^轮间休息 .*后自动继续/)).toBeVisible()
    await page.screenshot({ path: 'artifacts/promotion-round-wait.png', animations: 'disabled' })
    await page.clock.fastForward(170000)
    await expect(page.getByText('已发送 10 / 11', { exact: true })).toBeVisible()
    await page.clock.fastForward(11000)
    await expect(page.getByText('已发送 11 / 11', { exact: true })).toBeVisible()
    await expect(button('立即暂停')).toHaveCount(0)
  } finally {
    await f.close()
  }
})

test('发送设置在重载后生效，跨批次等待，达到每日上限保留待办', async () => {
  const f = await launchTestApp({ largeContacts: 12 })
  const { app, page } = f
  const btn = (name: string): Locator => page.getByRole('button', { name, exact: true })
  const tab = (name: string): Locator => page.getByRole('radio', { name, exact: true })
  try {
    await app.evaluate(({ ipcMain, BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false)
      let count = 0
      ipcMain.handle('wechat-desktop:publish', () => ({ state: ++count === 2 ? 'failed' : 'sent' }))
      ipcMain.on('fixture:attempts', (e) => {
        e.returnValue = count
      })
    })
    await btn('推广').click()
    await tab('发送管理').click()
    const seconds = page.getByLabel('发送间隔（秒）')
    await seconds.fill('0')
    await expect(btn('保存发送设置')).toBeDisabled()
    await seconds.fill('45')
    await page.getByLabel('每轮会话数').fill('1')
    await page.getByLabel('轮间休息（分钟）').fill('2')
    await page.getByLabel('每日尝试上限').fill('2')
    await btn('保存发送设置').click()
    await expect(page.getByText('今日已尝试 0 / 2')).toBeVisible()
    await tab('新建推广').click()
    await page.getByLabel('推广文案', { exact: true }).fill('已订阅的服务通知')
    const search = page.getByRole('searchbox', { name: '搜索联系人、备注、群名或微信号' })
    for (const name of ['产品测试群', '折叠群聊样本']) {
      await search.fill(name)
      await page.getByRole('checkbox', { name, exact: true }).click()
    }
    await page.clock.install()
    await btn('预览并确认 (2)').click()
    await btn('确认发送 (2)').click()
    await expect(page.getByText(/轮间休息 .*后自动继续/)).toBeVisible()
    await btn('立即暂停').click()
    await expect(btn('发送本批剩余 (1)')).toBeEnabled()
    await page.reload()
    await btn('推广').click()
    await tab('发送管理').click()
    await expect(seconds).toHaveValue('45')
    await expect(page.getByLabel('轮间休息（分钟）')).toHaveValue('2')
    await expect(page.getByText('今日已尝试 1 / 2')).toBeVisible()
    const changeOptOut = async (): Promise<void> => {
      for (const name of ['产品测试群', '折叠群聊样本']) {
        await search.fill(name)
        await page.getByRole('checkbox', { name, exact: true }).click()
      }
      await btn('保存拒收名单').click()
    }
    await btn('拒收名单 (0)').click()
    await changeOptOut()
    await tab('推广任务').click()
    await btn('发送本批剩余 (1)').click()
    await btn('确认发送').click()
    await expect(page.getByText(/已跳过拒收名单/).first()).toBeVisible()
    await page.reload()
    await btn('推广').click()
    await search.fill('产品测试群')
    await page.getByRole('checkbox', { name: '产品测试群', exact: true }).click()
    await expect(page.getByText(/1 个拒收会话/)).toBeVisible()
    await expect(btn('预览并确认 (0)')).toBeDisabled()
    await tab('发送管理').click()
    await btn('拒收名单 (2)').click()
    await changeOptOut()
    await tab('推广任务').click()
    await btn('发送本批剩余 (1)').click()
    await btn('确认发送').click()
    await expect(btn('立即暂停')).toBeVisible()
    await page.clock.fastForward(46000)
    await expect(btn('立即暂停')).toBeVisible()
    await page.clock.fastForward(75000)
    await expect(btn('重试')).toBeEnabled()
    await btn('重试').click()
    await btn('确认发送').click()
    await expect(page.getByText(/已达今日尝试上限/).first()).toBeVisible()
    await tab('发送管理').click()
    await expect(page.getByText('今日已尝试 2 / 2')).toBeVisible()
    expect(
      await app.evaluate(({ ipcMain }) => {
        const e = { returnValue: 0 }
        ipcMain.emit('fixture:attempts', e)
        return e.returnValue
      })
    ).toBe(2)
  } finally {
    await f.close()
  }
})
