import { describe, expect, it, vi } from 'vitest'
import type { WechatWindow } from '../../src/main/services/wechat-desktop-window'
import { checkPromotionGroup, publishInWindow } from '../../src/main/services/channel-promotion'

vi.mock('node:timers/promises', () => ({ setTimeout: async () => undefined }))
vi.mock('../../src/main/services/chat-service', () => ({}))
vi.mock('../../src/main/services/wechat-action-gateway', () => ({}))
vi.mock('../../src/main/services/wechat-desktop-window', () => ({}))

const request = {
  attempt: 'test',
  username: 'group@chatroom',
  groupName: '测试群（上海）',
  groupId: 'test-group',
  content: '模型报价\n7折',
  account: 'fixture'
}
const search = [{ left: 80, text: request.groupName }]
const title = [{ left: 350, text: '测试群 (上海) (48)' }]
const receipt = {
  id: 'new',
  serverId: '12345',
  sessionId: request.username,
  isSender: true,
  content: request.content,
  createTime: Math.floor(Date.now() / 1000)
}

function windowFixture(): WechatWindow {
  return {
    key: vi.fn(),
    paste: vi.fn(),
    verifyInput: vi.fn().mockResolvedValue(undefined),
    header: vi.fn().mockResolvedValueOnce(search).mockResolvedValue(title),
    restore: vi.fn()
  }
}

describe('微信桌面推广', () => {
  it('refuses duplicate names and a changed target ID', () => {
    const group = {
      md5: request.groupId,
      m_nsUsrName: request.username,
      m_nsNickName: request.groupName,
      type: 'group' as const
    }
    expect(() => checkPromotionGroup(request, [group])).not.toThrow()
    expect(() => checkPromotionGroup(request, [group, { ...group, md5: 'other' }])).toThrow(/同名/)
    expect(() =>
      checkPromotionGroup(request, [{ ...group, m_nsUsrName: 'other@chatroom' }])
    ).toThrow(/变更/)
  })

  it('verifies search, title, input and a new outgoing record for the selected group', async () => {
    const desktop = windowFixture()
    const recent = vi.fn().mockResolvedValueOnce([]).mockResolvedValue([receipt])
    expect(await publishInWindow(desktop, request, recent)).toEqual({ success: true })
    expect(vi.mocked(desktop.key).mock.calls).toEqual([['search'], ['enter'], ['enter']])
    expect(vi.mocked(desktop.verifyInput).mock.calls).toEqual([
      [request.groupName, 'search'],
      [request.content]
    ])
    expect(desktop.restore).toHaveBeenCalledOnce()
  })

  it('opens the result when the exact text was selected in the search box even if OCR missed it', async () => {
    const desktop = windowFixture()
    desktop.verifyInput = vi.fn().mockResolvedValueOnce('search-selected')
    desktop.header = vi.fn(async (region) => (region === 'search' ? [] : title))
    const recent = vi.fn().mockResolvedValueOnce([]).mockResolvedValue([receipt])
    expect(await publishInWindow(desktop, request, recent)).toEqual({ success: true })
    expect(vi.mocked(desktop.key).mock.calls).toEqual([['search'], ['enter'], ['enter']])
    expect(vi.mocked(desktop.paste).mock.calls).toEqual([[request.groupName], [request.content]])
  })

  it('does not paste into the wrong search result even with a verified selection', async () => {
    const desktop = windowFixture()
    desktop.verifyInput = vi.fn().mockResolvedValueOnce('search-selected')
    desktop.header = vi.fn().mockResolvedValue([{ left: 350, text: '其他群(42)' }])
    expect((await publishInWindow(desktop, request, async () => [])).error).toContain('群标题')
    expect(vi.mocked(desktop.key).mock.calls).toEqual([['search'], ['enter']])
    expect(desktop.paste).toHaveBeenCalledTimes(1)
  })

  it('never opens a result when search readback fails', async () => {
    const desktop = windowFixture()
    desktop.verifyInput = vi.fn().mockRejectedValue(new Error('搜索框内容不一致'))
    expect((await publishInWindow(desktop, request, async () => [])).error).toContain('搜索框')
    expect(vi.mocked(desktop.key).mock.calls).toEqual([['search']])
  })

  it('joins a split title and count but rejects a longer group with the same suffix', async () => {
    for (const prefix of ['', '其他']) {
      const desktop = windowFixture()
      desktop.header = vi
        .fn()
        .mockResolvedValueOnce(search)
        .mockResolvedValue([
          { left: 325, text: prefix + '测试群' },
          { left: 400, text: '（上海）' },
          { left: 465, text: '（ 48 ）' }
        ])
      const recent = vi.fn().mockResolvedValueOnce([]).mockResolvedValue([receipt])
      expect((await publishInWindow(desktop, request, recent)).success).toBe(!prefix)
    }
  })

  it('stops if the title changes before submitting', async () => {
    const desktop = windowFixture()
    desktop.header = vi
      .fn()
      .mockResolvedValueOnce(search)
      .mockResolvedValueOnce(title)
      .mockResolvedValue([{ left: 340, text: '其他群(48)' }])
    expect((await publishInWindow(desktop, request, async () => [])).success).toBe(false)
    expect(vi.mocked(desktop.key).mock.calls).toEqual([['search'], ['enter']])
  })

  it('waits for a rendered header without repeating the search or message', async () => {
    const desktop = windowFixture()
    desktop.header = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(search)
      .mockResolvedValueOnce([])
      .mockResolvedValue([{ left: 348, text: '+' }, ...title])
    const recent = vi.fn().mockResolvedValueOnce([]).mockResolvedValue([receipt])
    expect((await publishInWindow(desktop, request, recent)).success).toBe(true)
    expect(vi.mocked(desktop.key).mock.calls).toEqual([['search'], ['enter'], ['enter']])
    expect(desktop.paste).toHaveBeenCalledTimes(2)
  })

  it('does not press Enter if all search captures are empty', async () => {
    const desktop = windowFixture()
    desktop.header = vi.fn().mockResolvedValue([])
    const result = await publishInWindow(desktop, request, async () => [])
    expect(result.error).toContain('搜索框')
    expect(desktop.header).toHaveBeenCalledTimes(3)
    expect(vi.mocked(desktop.key).mock.calls).toEqual([['search']])
    expect(desktop.restore).toHaveBeenCalledOnce()
  })

  it('requires server confirmation in the intended conversation', async () => {
    const desktop = windowFixture()
    const recent = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValue([
        { ...receipt, sessionId: 'other@chatroom' },
        { ...receipt, serverId: '0' }
      ])
    expect((await publishInWindow(desktop, request, recent)).uncertain).toBe(true)
  })

  it('recognizes a group title and participant count on separate OCR lines', async () => {
    const desktop = windowFixture()
    desktop.header = vi
      .fn()
      .mockResolvedValueOnce(search)
      .mockResolvedValue([
        { left: 325, text: '测 试 群 （ 上 海 ）' },
        { left: 465, text: '（ 48 ）' }
      ])
    const recent = vi.fn().mockResolvedValueOnce([]).mockResolvedValue([receipt])
    expect((await publishInWindow(desktop, request, recent)).success).toBe(true)
  })

  it('does not send into an existing draft', async () => {
    const desktop = windowFixture()
    desktop.verifyInput = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValue(new Error('草稿冲突'))
    expect((await publishInWindow(desktop, request, async () => [])).error).toBe('草稿冲突')
    expect(vi.mocked(desktop.key).mock.calls).toEqual([['search'], ['enter']])
  })

  it('keeps the result uncertain for an old matching message and another sender', async () => {
    const desktop = windowFixture()
    const recent = vi
      .fn()
      .mockResolvedValueOnce([receipt])
      .mockResolvedValue([receipt, { ...receipt, id: 'other', isSender: false }])
    expect((await publishInWindow(desktop, request, recent)).uncertain).toBe(true)
    expect(vi.mocked(desktop.key).mock.calls).toEqual([['search'], ['enter'], ['enter']])
  })
})

describe('好友推广目标核验', () => {
  const user = {
    md5: 'person',
    m_nsUsrName: 'wxid_friend',
    m_nsNickName: '林',
    remark: '客户林',
    type: 'user' as const
  }
  const direct = {
    ...request,
    recipientType: 'user' as const,
    groupId: user.md5,
    username: user.m_nsUsrName,
    groupName: user.remark
  }
  it('使用唯一备注，拒绝同名、公众号、类型错误和旧标识', () => {
    expect(() => checkPromotionGroup(direct, [user])).not.toThrow()
    expect(() => checkPromotionGroup(direct, [user, { ...user, md5: 'other' }])).toThrow(/同名/)
    expect(() =>
      checkPromotionGroup({ ...direct, mode: 'external' }, [
        user,
        { ...user, md5: 'other', m_nsUsrName: 'x' }
      ])
    ).not.toThrow()
    for (const c of [
      { ...user, isOfficialAccount: true },
      { ...user, remark: '新备注' },
      { ...user, md5: 'other' }
    ])
      expect(() => checkPromotionGroup(direct, [c])).toThrow()
    expect(() => checkPromotionGroup({ ...direct, recipientType: 'group' }, [user])).toThrow()
  })
  it('好友标题必须完整匹配两次，不能把同名群当好友', async () => {
    for (const heading of ['客户林(42)', '林', '客户林']) {
      const desktop = windowFixture()
      desktop.verifyInput = vi.fn().mockResolvedValueOnce('search-selected')
      desktop.header = vi.fn().mockResolvedValue([{ left: 330, text: heading }])
      const recent = vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValue([{ ...receipt, sessionId: user.m_nsUsrName }])
      const result = await publishInWindow(desktop, direct, recent)
      expect(result.success).toBe(heading === '客户林')
      expect(desktop.paste).toHaveBeenCalledTimes(result.success ? 2 : 1)
      if (result.success) expect(desktop.header).toHaveBeenCalledTimes(2)
    }
  })
})
