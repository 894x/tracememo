import { setTimeout as wait } from 'node:timers/promises'
import { createHash } from 'node:crypto'
import type {
  ChannelPromotionRequest,
  ChannelPromotionResult
} from '../../shared/channel-promotion'
import { displayContactName } from '../../shared/contact-name'
import type { Contact, Message } from '../../shared/types'
import { openWechatWindow, type WechatWindow } from './wechat-desktop-window'
import { wechatActionGateway } from './wechat-action-gateway'
import * as chat from './chat-service'

const normalize = (text: string): string =>
  text.normalize('NFKC').toLowerCase().replace(/\s+/gu, '')
const messageText = (text: string): string => text.replace(/\r\n/g, '\n')

export function checkPromotionGroup(request: ChannelPromotionRequest, contacts: Contact[]): void {
  const target = contacts.find((contact) => contact.md5 === request.groupId)
  if (
    !target ||
    target.type !== 'group' ||
    target.m_nsUsrName !== request.username ||
    !target.m_nsUsrName.endsWith('@chatroom') ||
    displayContactName(target) !== request.groupName
  )
    throw new Error('群聊信息已变更，请重新选择目标群')
  const name = normalize(request.groupName)
  if (!name || name.endsWith('@chatroom') || /[\r\n]/.test(request.groupName))
    throw new Error('请在微信为此群设置可搜索的唯一群名')
  if (
    contacts.some(
      (contact) =>
        contact.md5 !== target.md5 &&
        [contact.m_nsNickName, contact.remark, contact.wechatNickname].some(
          (label) => label && normalize(label) === name
        )
    )
  )
    throw new Error('存在同名会话，请在微信设置不同的群名后再发布')
}

async function verifyHeader(
  desktop: WechatWindow,
  region: 'search' | 'title',
  name: string
): Promise<void> {
  const expected = normalize(name)
  // Re-read the rendered surface at different scales. Never replay the keystrokes.
  for (const zoom of [2, 1.5, 2.5]) {
    if (zoom !== 2) await wait(200)
    const lines = await desktop.header(region, zoom)
    if (region === 'search') {
      const query = lines.filter((line) => line.left < 300).sort((a, b) => a.left - b.left)
      if (query.some((line) => line.left < 200 && normalize(line.text) === expected)) return
      if (query[0]?.left < 200 && normalize(query.map((line) => line.text).join('')) === expected)
        return
      continue
    }
    const title = lines.filter((line) => line.left >= 200).sort((a, b) => a.left - b.left)
    // Keep the full name when OCR splits it. Matching only the last fragment
    // could accept another group whose name ends with the target name.
    const parts = title.map((line) => normalize(line.text)).filter(Boolean)
    if (parts[0] === '+' && !expected.startsWith('+')) parts.shift()
    const heading = parts.join('')
    if (/^\(\d+\)$/.test(heading.slice(expected.length)) && heading.startsWith(expected)) return
  }
  throw new Error(
    region === 'search'
      ? '未识别到搜索框中的完整群名，请确认微信处于聊天页，搜索框可见'
      : '未能核对群标题和人数，请放大微信窗口，确认群名完整可见'
  )
}

type Receipt = Pick<
  Message,
  'id' | 'isSender' | 'content' | 'recalled' | 'createTime' | 'serverId' | 'sessionId'
>
type Delivery = { success: boolean; error?: string; uncertain?: boolean }

export async function publishInWindow(
  desktop: WechatWindow,
  request: ChannelPromotionRequest,
  recent: (from: number) => Promise<Receipt[]>
): Promise<Delivery> {
  let submitted = false
  try {
    desktop.key('search')
    await wait(300)
    desktop.paste(request.groupName)
    await wait(650)
    const selection = await desktop.verifyInput(request.groupName, 'search')
    if (selection !== 'search-selected') await verifyHeader(desktop, 'search', request.groupName)
    desktop.key('enter')
    await wait(750)
    await verifyHeader(desktop, 'title', request.groupName)
    const from = Math.floor(Date.now() / 1000) - 3
    const existing = await recent(from)
    const before = new Set(existing.map((row) => row.id))
    const serverIds = new Set(existing.map((row) => row.serverId))
    desktop.paste(request.content)
    await wait(250)
    await desktop.verifyInput(request.content)
    await verifyHeader(desktop, 'title', request.groupName)
    submitted = true
    desktop.key('enter')
    for (let i = 0; i < 12; i++) {
      await wait(650)
      const rows = await recent(from)
      if (
        rows.some(
          (row) =>
            row.isSender &&
            !row.recalled &&
            row.id &&
            row.sessionId === request.username &&
            row.serverId &&
            row.serverId !== '0' &&
            !serverIds.has(row.serverId) &&
            !before.has(row.id) &&
            (row.createTime ?? 0) >= from &&
            messageText(row.content) === messageText(request.content)
        )
      )
        return { success: true }
    }
    return {
      success: false,
      uncertain: true,
      error: '已按回车，未查到本群新发记录。请核对微信及发送快捷键，避免重复发送。'
    }
  } catch (reason) {
    return {
      success: false,
      uncertain: submitted,
      error: reason instanceof Error ? reason.message : '微信窗口操作失败'
    }
  } finally {
    desktop.restore()
  }
}

let busy = false
export async function publishPromotion(
  request: ChannelPromotionRequest,
  stillActive: () => boolean
): Promise<ChannelPromotionResult> {
  if (busy) return { state: 'failed', error: '已有推广正在发送，请稍后重试' }
  if (
    !request ||
    !['attempt', 'account', 'groupId', 'username', 'groupName', 'content'].every((key) => {
      const value = request[key as keyof ChannelPromotionRequest]
      return typeof value === 'string' && value.trim() && value.length < 4096
    }) ||
    request.content.length > 2000 ||
    request.content !== request.content.trim()
  )
    return { state: 'failed', error: '请检查推广目标和文案，文字上限为 2000 字' }
  const guard = (): void => {
    if (!stillActive() || !chat.isReady() || chat.getCurrentAccountRoot() !== request.account)
      throw new Error('推广账号已切换或连接已断开')
  }
  busy = true
  try {
    const key = createHash('sha256')
      .update(JSON.stringify([request.account, request.username, request.attempt]))
      .digest('hex')
    const result = await wechatActionGateway.execute(
      {
        origin: 'user_manual',
        purpose: 'channel_promotion',
        triggerType: 'user',
        idempotencyKey: 'promotion:' + key,
        recipient: { type: 'group', id: request.username, name: request.groupName },
        content: { type: 'text', text: request.content }
      },
      async () => {
        try {
          guard()
          checkPromotionGroup(request, await chat.listContactsAsync())
          guard()
          const desktop = await openWechatWindow(guard)
          return publishInWindow(desktop, request, async (from) => {
            guard()
            const rows = await chat.listMessagesAsync(request.groupId, from, undefined, {
              limit: 100
            })
            guard()
            return rows
          })
        } catch (reason) {
          return {
            success: false,
            error: reason instanceof Error ? reason.message : '微信窗口不可用'
          }
        }
      }
    )
    if (result.status === 'sent') return { state: 'sent' }
    return {
      state: result.errorCode === 'DELIVERY_UNCERTAIN' ? 'uncertain' : 'failed',
      error: result.reason
    }
  } finally {
    busy = false
  }
}
