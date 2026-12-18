export interface ChannelPromotionRequest {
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
