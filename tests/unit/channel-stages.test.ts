import { describe, expect, it } from 'vitest'
import type { Contact, Message } from '../../src/shared/types'
import {
  buildCollector,
  defaultRule,
  extractOffers,
  mergeScan,
  offerHistory,
  updateHistory,
  type Quote,
  type Listing
} from '../../src/renderer/src/features/channels/quotes'
import {
  calculatePrice,
  normalPrice,
  pricingModes,
  quoteIssue,
  revision,
  stateOf,
  eligible
} from '../../src/renderer/src/features/channels/pricing'
import { blankResource, makeComparator } from '../../src/renderer/src/features/channels/comparison'
import {
  exportBook,
  restoreBook,
  scanSignature,
  type Book
} from '../../src/renderer/src/features/channels/channelData'
import { defaultView, orderRows } from '../../src/renderer/src/features/channels/marketView'
const group = { md5: 'group', type: 'group', m_nsNickName: '测试群' } as Contact
const resource = {
  ...blankResource,
  id: 'r',
  model: 'MiniMax M4',
  channel: '自部署',
  discount: '6折'
}
const raw = 'MiniMax M4 自部署4折，GPT-5 官转7折'
function read(content = raw, previous?: Listing, recalled = false): Listing {
  return buildCollector(
    defaultRule,
    [],
    undefined,
    () => previous
  )(group, [
    { id: '1', content, recalled, type: 'text', senderId: 'seller', createTime: 1000 } as Message
  ])[0]
}
const first = (row: Listing): Quote => [...offerHistory([row]).values()][0][0]
describe('报价一致性和成本保护', () => {
  it('排除非报价百分比，同时支持分句供需、中文折扣和共价', () => {
    expect(
      extractOffers('MiniMax M4 自部署四折 可用率99%，充值返10%，开票加6%').map((q) => q.discount)
    ).toEqual(['4折'])
    expect(
      extractOffers('MiniMax M4 和 GPT-5 官转均六五折').map((q) => [q.model, q.discount])
    ).toEqual([
      ['MiniMax M4', '6.5折'],
      ['GPT 5', '6.5折']
    ])
    expect(read('求购 GPT5，另出MiniMax M4自部署4折').offers).toHaveLength(1)
    expect(normalPrice('７．８')).toBe('7.8折')
    expect(normalPrice('78')).toBe('')
    expect(normalPrice('面议')).toBe('面议')
  })
  it('已核价遇到原文变价，旧报价不再参与低价、推广或队列重发', () => {
    const original = read()
    original.offers[0].verified = true
    const q = first(original)
    const compare = makeComparator([resource])
    const refs = [{ id: q.id, version: revision(q, compare(q)) }]
    expect(quoteIssue(refs, new Map([[q.id, q]]), new Map([[q.id, compare(q)]]))).toBe('')
    const changed = mergeScan(original, read('MiniMax M4 自部署8折', original))!
    const next = first(changed)
    expect(next).toMatchObject({ discount: '4折', observed: '8折', sourceChanged: true })
    expect(stateOf(next)).toBe('原文有变')
    expect(eligible(next)).toBe(false)
    expect(quoteIssue(refs, new Map([[q.id, next]]), new Map([[q.id, compare(next)]]))).toContain(
      '重新核价'
    )
    expect(changed.offers[1].unavailable).toBe(true)
    expect(mergeScan(changed, read('MiniMax M4 自部署8折', changed))).toBeUndefined()
    expect(stateOf(q, 1, 87400000)).toBe('已过期')
    expect(
      quoteIssue(
        refs,
        new Map([[q.id, q]]),
        new Map([[q.id, { ...compare(q), base: { ...resource, discount: '7折' } }]])
      )
    ).toContain('成本')
  })
  it('撤回和删除所有报价后保留历史但禁用，缩小筛选不删记录', () => {
    const row = read()
    for (const next of [read('', row, true), read('已售完', row)])
      expect(mergeScan(row, next)!.offers.every((q) => q.unavailable)).toBe(true)
    expect(mergeScan(row, { ...row, offers: row.offers.slice(0, 1) })).toBeUndefined()
  })
  it('按拿货成本、核实群价、毛利率和手工售价分别计算', () => {
    const q = first(read())
    expect(calculatePrice(q, '6折', pricingModes[0], '5', '')).toMatchObject({
      sale: '6.5折',
      below: false,
      margin: '7.7%'
    })
    expect(calculatePrice(q, '6折', pricingModes[1], '5', '').valid).toBe(false)
    expect(calculatePrice({ ...q, verified: true }, '6折', pricingModes[1], '5', '')).toMatchObject(
      { below: true, sale: '4.5折' }
    )
    expect(calculatePrice(q, '6折', pricingModes[2], '25', '').sale).toBe('8折')
    expect(calculatePrice(q, '6折', pricingModes[2], '100', '').valid).toBe(false)
    expect(calculatePrice(q, '6折', pricingModes[3], '', '7.2').sale).toBe('7.2折')
  })
  it('增量更新只替换涉及的报价组，并支持表头排序', () => {
    const old = read()
    const other = { ...old, id: '2', time: 2000, senderId: 'other' }
    const prev = offerHistory([old, other])
    const changed = read('MiniMax M4 自部署9折')
    const next = updateHistory(prev, new Map([[old.id, old]]), [changed])
    expect(next).toEqual(offerHistory([changed, other]))
    expect(next.size).toBe(3)
    const items = [...next.values()].map((q) => q[0])
    orderRows(items, { ...defaultView, sort: 3, reverse: true }, makeComparator([resource]))
    expect(items[0].discount).toBe('9折')
    expect(scanSignature([resource])).toBe(scanSignature([{ ...resource, discount: '5折' }]))
  })
  it('完整恢复同账号，禁用自动运行，拒绝错账号和错误结构', () => {
    const row = read()
    const data: Book = {
      resources: [resource],
      listings: new Map([[row.id, row]]),
      history: offerHistory([row]),
      people: new Map(),
      tasks: [
        {
          id: 't',
          content: 'text',
          groupName: '群',
          groupId: 'g',
          username: 'g',
          state: 'queued',
          createdAt: 1,
          updatedAt: 1
        }
      ],
      rule: { ...defaultRule, auto: true, continuous: true },
      templates: ['测试 {报价}'],
      logs: [],
      backupAt: 0,
      backupDays: 7,
      lastScan: 3,
      checkpoints: { group: 3 }
    }
    const raw = exportBook(data, 'A')
    const restored = restoreBook(raw, 'A')
    expect(restored).toMatchObject({
      templates: data.templates,
      resources: data.resources,
      rule: { auto: false, continuous: false },
      backupDays: 0,
      checkpoints: {}
    })
    expect(restored.tasks[0].state).toBe('uncertain')
    expect(restored.history).toEqual(data.history)
    expect(() => restoreBook(raw, 'B')).toThrow('账号')
    expect(() => restoreBook(JSON.stringify({ ...JSON.parse(raw), listings: [{}] }), 'A')).toThrow()
  })
})
