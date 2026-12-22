import { describe, it, expect } from 'vitest'
import type { Contact, Message } from '../../src/shared/types'
import {
  collect,
  defaultRule,
  mergeScan,
  offerHistory
} from '../../src/renderer/src/features/channels/quotes'
import { scanWindows, reviewSize } from '../../src/renderer/src/features/channels/monitor'

const rule = { ...defaultRule, auto: true, continuous: true, groups: ['group'], historyHours: 24 }
const group = { type: 'group', md5: 'group', m_nsNickName: '测试群' } as Contact
function listing(content: string, id = '1', time = 500): ReturnType<typeof collect>[number] {
  const message = { content, id, type: 'text', createTime: time, senderId: 'seller' } as Message
  return collect(group, [message], rule)[0]
}

describe('时刻监控', () => {
  it('首次按范围补采，掉线时间超过范围时从上次成功位置恢复，普通自动采集保持原行为', () => {
    const end = 500000
    expect(scanWindows(rule, end, 0)).toEqual([[end - 86400, end]])
    expect(scanWindows(rule, end, 10000, 24)).toEqual([[9910, end]])
    expect(scanWindows(rule, end, end - 7)).toEqual([[end - 97, end]])
    expect(scanWindows(defaultRule, end, 0)).toEqual([[end - 90, end]])
    expect(scanWindows(defaultRule, end, 0, 1)).toEqual([[end - 3600, end]])
  })
  it('每分钟回看近 15 分钟延迟消息，保留更早的断线检查点', () => {
    const end = 100000
    expect(scanWindows(rule, end, end - 20, undefined, undefined, true)).toEqual([[end - 900, end]])
    expect(scanWindows(rule, end, end - 3600, undefined, undefined, true)).toEqual([
      [end - 3690, end]
    ])
    expect(scanWindows(defaultRule, end, end - 30, undefined, undefined, true)).toEqual([
      [end - 900, end]
    ])
    const [older, recent] = scanWindows(rule, end, end - 20, undefined, end, true)
    expect(older[1] + 1).toBe(recent[0])
  })
  it('分段回查历史并优先拉取最近消息', () => {
    const end = 100000
    const windows = scanWindows(rule, end, end - 10, undefined, end)
    expect(windows.pop()).toEqual([end - 100, end])
    expect(windows[0][1]).toBe(end - 101)
    const next = scanWindows(rule, end + 60, end, undefined, end - reviewSize(rule))
    expect(next[0][1]).toBeGreaterThanOrEqual(windows[0][0] - 1)
    expect(scanWindows(rule, end, 0, 24, end)).toHaveLength(1)
  })
  it('同一消息变价原位更新，原价恢复也能识别，无变化不写入', () => {
    const original = listing('GPT-5 官转8折，GLM 5.3 号池5折')
    const changed = listing('GPT-5 官转6折，GLM 5.3 号池5折，Kimi 3.1 官转3折')
    const result = mergeScan(original, changed)!
    expect(result.offers.map((o) => o.discount)).toEqual(['6折', '5折', '3折'])
    expect(result.text).toBe(changed.text)
    expect(mergeScan(result, changed)).toBeUndefined()
    expect(mergeScan(result, original)?.offers[0].discount).toBe('8折')
    expect(mergeScan(original, { ...original, sender: '新昵称' })?.sender).toBe('新昵称')
  })
  it('同一发布者发新消息，最新报价排在历史记录首位', () => {
    const old = listing('GPT-5 官转8折')
    const next = listing('GPT-5 官转6折', '2', 501)
    const history = offerHistory([old, next])
    expect(history.size).toBe(1)
    expect([...history.values()][0].map((o) => o.discount)).toEqual(['6折', '8折'])
  })
  it('保留核价、手工修正、忽略和删除状态，来源变化提示复核', () => {
    const old = listing('GPT-5 官转8折，GLM 5.3 号池5折，Kimi 3.1 官转3折')
    old.offers[0].verified = true
    old.offers[1].ignored = true
    old.offers.pop()
    const changed = listing('GPT-5 官转7折，GLM 5.3 号池6折，Kimi 3.1 官转4折')
    const result = mergeScan(old, changed)!
    expect(result.offers).toHaveLength(2)
    expect(result.offers[0]).toMatchObject({ verified: true, discount: '8折', sourceChanged: true })
    expect(result.offers[1]).toMatchObject({ ignored: true, discount: '6折' })
    expect(mergeScan(result, changed)).toBeUndefined()
    expect(mergeScan({ ...old, offers: [], text: '' }, changed)).toBeUndefined()
    old.offers[0] = { ...old.offers[0], verified: false, edited: true, discount: '4.5折' }
    expect(mergeScan(old, changed)?.offers[0].discount).toBe('4.5折')
  })
})
