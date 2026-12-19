import { describe, expect, it } from 'vitest'
import type { Contact, Message } from '../../src/shared/types'
import {
  collect,
  defaultRule,
  extractOffers,
  multiplier,
  offerHistory
} from '../../src/renderer/src/features/channels/quotes'

const group: Contact = {
  md5: 'fixture-md5',
  m_nsUsrName: 'fixture@chatroom',
  m_nsNickName: '样本群',
  type: 'group'
}
const message: Message = {
  id: 'm1',
  type: '普通文本',
  from: 'user',
  name: '样本发布者',
  isSender: false,
  datetime: '',
  senderId: 'fixture-seller',
  content: 'GLM 5.3 火山官转37折',
  createTime: 100
}

describe('模型渠道', () => {
  it('拆分共用报价的两个档位，同一行多个版本只继承品牌', () => {
    const rows = extractOffers(
      [
        '可灵kling4.5官方资源已上线！',
        '支持生成 3–45 秒的视频',
        '特价71折！量大再谈！',
        '【kling-official】国外版',
        '【kling-official-cn】国内版',
        '🐼minimax m4 海外版官方资源78折',
        '🐼deepseek v4.1flash1017自部署 22折',
        '🐼glm5.3火山官转37折，5.4原厂官转47折',
        '🐼kimi k3.1系列原厂官转65折',
        '🐼qwen 4系列阿里云 64折 3.8系列5折'
      ].join('\n')
    )
    expect(rows.map((o) => [o.model, o.channel, o.discount, o.tier])).toEqual([
      ['Kling 4.5', '官方资源国外版', '71折', 'kling-official'],
      ['Kling 4.5', '官方资源国内版', '71折', 'kling-official-cn'],
      ['MiniMax m4', '海外版官方资源', '78折', ''],
      ['DeepSeek v4.1flash1017', '自部署', '22折', ''],
      ['GLM 5.3', '火山官转', '37折', ''],
      ['GLM 5.4', '原厂官转', '47折', ''],
      ['Kimi k3.1系列', '原厂官转', '65折', ''],
      ['Qwen 4系列', '阿里云', '64折', ''],
      ['Qwen 3.8系列', '', '5折', '']
    ])
  })
  it('区分单数字、两位数字、倍率和待询价', () => {
    expect(['71折', '7.1折', '5折', '65%', '0.05倍率', '面议', ''].map(multiplier)).toEqual([
      0.71,
      0.71,
      0.5,
      0.65,
      0.05,
      null,
      null
    ])
    expect(extractOffers('测试+ 2.1 官转面议', '测试+')[0]?.model).toBe('测试+ 2.1')
  })
  it('跳过自己的消息、求购和无关报价，按发布者与渠道保留历史', () => {
    const messages = [
      message,
      { ...message, id: 'm2', isSender: true },
      { ...message, id: 'm3', content: '求购GLM 3折' },
      { ...message, id: 'm4', content: 'Kimi 4折' },
      { ...message, id: 'm5', senderId: 'fixture-other' }
    ]
    const listings = collect(group, messages, { ...defaultRule, include: 'glm' })
    expect(listings).toHaveLength(2)
    const next = collect(
      { ...group, md5: 'fixture-other-group' },
      [{ ...message, createTime: 101, content: 'GLM5.3火山官转35折，5.4原厂官转4折' }],
      defaultRule
    )
    const history = offerHistory([...listings, ...next])
    expect(history.size).toBe(3)
    expect(Array.from(history.values())[0].map((q) => q.discount)).toEqual(['35折', '37折'])
    expect(offerHistory(listings.map((item) => ({ ...item, senderId: undefined }))).size).toBe(2)
  })
})
