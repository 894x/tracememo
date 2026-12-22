import type { Contact } from './types'
import { displayContactName, visibleNamePart } from './contact-name'
import { isEnterpriseSession, isGroupSession } from './wechat-identities'

export interface ChannelPromotionRequest {
  // Legacy tasks target ordinary groups via the desktop adapter.
  recipientType?: 'user' | 'group'
  mode?: 'assisted' | 'external'
  attempt: string
  account: string
  groupId: string
  username: string
  groupName: string
  content: string
}

export interface ChannelPromotionResult {
  state: 'sent' | 'failed' | 'uncertain'
  error?: string
}

export function promotionName(c: Contact): string {
  return c.type === 'user'
    ? visibleNamePart(c.remark) || displayContactName(c)
    : displayContactName(c)
}

export function isPromotionContact(c: Contact, self?: string): boolean {
  const id = c.m_nsUsrName
  if (!id || !c.md5 || c.isOfficialAccount || id === self || isEnterpriseSession(id)) return false
  if (c.type === 'group') return id.endsWith('@chatroom')
  return (
    c.type === 'user' &&
    !isGroupSession(id) &&
    !/^(?:gh_|filehelper$|weixin$|fmessage$|newsapp$|weixinteam$|notification_messages$|medianote$|floatbottle$|qmessage$|tmessage$|weixinreminder$|officialaccounts$)/i.test(
      id
    )
  )
}
