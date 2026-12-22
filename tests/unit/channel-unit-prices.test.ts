import { describe, it, expect } from 'vitest'
import {
  collect,
  defaultRule,
  extractOffers,
  mergeScan,
  offerHistory,
  multiplier,
  type Listing
} from '../../src/renderer/src/features/channels/quotes'
import { blankResource, makeComparator } from '../../src/renderer/src/features/channels/comparison'
import {
  calculatePrice,
  pricingModes,
  normalPrice,
  stateOf,
  quoteIssue,
  revision
} from '../../src/renderer/src/features/channels/pricing'
import { onlyModels } from '../../src/renderer/src/features/channels/catalog'
import type { Contact, Message } from '../../src/shared/types'
const group = { md5: 'fixture', type: 'group', m_nsNickName: '演示群' } as Contact
const ad = [
  '视频模型更新 sd2.6，可灵4.5 已上线',
  'HappyWan：480P ￥0.12/秒 | 720P ¥0.26/秒 | 1080P ¥0.48/秒',
  'GPT6.3 Astra特惠倍率0.26',
  'Seedance 2.6：720P ¥0.52/秒，按条 ¥7.5/条',
  'Seedance 2.6 Flash：720P ¥0.11/秒，按条 ¥6/条',
  '可灵4.5：低至 ¥0.33/秒 1080p按条6/条',
  'MiniMax H3 768P ¥0.05/秒 |',
  '图片模型低至 ¥0.03/张起',
  '新用户送500积分'
].join('\n')
const row = (content: string, id = 'one', time = 1): Listing =>
  collect(
    group,
    [{ id, senderId: 'fixture', type: 'text', content, createTime: time } as Message],
    defaultRule
  )[0]
describe('模型群单价和前置倍率', () => {
  it('同消息逐型号分辨率提取，不把无型号的图片价格接到上一行', () => {
    const parsed = extractOffers(ad)
    expect(parsed.map((o) => [o.model, o.tier, o.discount])).toEqual([
      ['HappyWan', '480P', '¥0.12/秒'],
      ['HappyWan', '720P', '¥0.26/秒'],
      ['HappyWan', '1080P', '¥0.48/秒'],
      ['GPT 6.3 Astra', '', '0.26倍率'],
      ['Seedance 2.6', '720P', '¥0.52/秒'],
      ['Seedance 2.6', '720P', '¥7.5/条'],
      ['Seedance 2.6 Flash', '720P', '¥0.11/秒'],
      ['Seedance 2.6 Flash', '720P', '¥6/条'],
      ['Kling 4.5', '', '¥0.33/秒'],
      ['Kling 4.5', '1080P', '6/条'],
      ['MiniMax H3', '768P', '¥0.05/秒']
    ])
    expect(offerHistory([row(ad)]).size).toBe(11)
    expect(multiplier(parsed[3].discount)).toBe(0.26)
  })
  it('继承标题，支持相同计量的换行、多分辨率和明确的币种', () => {
    const text = 'seedance2.5 满血API\n480p 0.4/s\n720P 0.66元/秒\n1080P $0.1/sec'
    expect(extractOffers(text).map((o) => [o.model, o.tier, o.discount])).toEqual([
      ['Seedance 2.5', '480P', '0.4/秒'],
      ['Seedance 2.5', '720P', '¥0.66/秒'],
      ['Seedance 2.5', '1080P', '$0.1/秒']
    ])
    expect(extractOffers('GPT-5 倍率：0.28，GLM5.3 号池5折').map((o) => o.discount)).toEqual([
      '0.28倍率',
      '5折'
    ])
    expect(extractOffers('新用户注册 500 积分\n今天有 12/秒')).toEqual([])
    expect(extractOffers('Seedance 2.5 API 480P 720P 1080P 新用户 500 积分')).toEqual([])
  })
  it('跨行单价沿用同一型号的渠道，切换型号后清空，H3 简写和全名一致', () => {
    const offers = collect(
      group,
      [
        {
          id: 'a',
          type: 'text',
          content: 'MiniMax H3 官转\n480P 0.4/s\n720P 0.6/s\nSD2.5 0.7/s'
        } as Message
      ],
      { ...defaultRule, scope: onlyModels, custom: 'minmaxH3，sd2.5' }
    )[0].offers
    expect(offers.map((o) => [o.model, o.channel, o.tier])).toEqual([
      ['MiniMax H3', '官转', '480P'],
      ['MiniMax H3', '官转', '720P'],
      ['Seedance 2.5', '', '']
    ])
  })
  it('指定范围继续按型号筛选，单位价格不能当折扣参与比价或加价推广', () => {
    const offers = collect(group, [{ id: 'a', type: 'text', content: ad } as Message], {
      ...defaultRule,
      scope: onlyModels,
      custom: 'sd2.6'
    })[0].offers
    expect(offers).toHaveLength(4)
    const q = [...offerHistory([row('SD2.5 官转 720P 0.4/s')]).values()][0][0]
    const compare = makeComparator([
      { ...blankResource, model: 'Seedance 2.5', discount: '6折', channel: '官转' }
    ])
    expect(compare(q).gap).toBeUndefined()
    expect(
      quoteIssue(
        [{ id: q.id, version: revision(q, compare(q)) }],
        new Map([[q.id, q]]),
        new Map([[q.id, compare(q)]])
      )
    ).toContain('单价')
    expect(calculatePrice(q, '6折', pricingModes[0], '5', '').valid).toBe(false)
    expect(normalPrice('￥0.52/秒')).toBe('¥0.52/秒')
    expect(normalPrice('0.4/s')).toBe('0.4/秒')
    expect(stateOf({ ...q, verified: true })).toBe('已核价')
  })
  it('历史补采仅补漏项，重复扫描不新增，变价只更新相同规格单位', () => {
    const first = row('SD2.5 720P 0.4/s，按条6/条')
    const next = row('SD2.5 720P 0.5/s，按条6/条')
    expect(mergeScan(first, first)).toBeUndefined()
    expect(mergeScan(first, next)?.offers.map((o) => o.discount)).toEqual(['0.5/秒', '6/条'])
    expect(offerHistory([first, row('SD2.5 720P 0.5/s', 'two', 2)]).size).toBe(2)
    const complete = row('GPT-5 5折\nSD2.5 720p 0.4/s')
    const previous = {
      ...complete,
      offers: complete.offers.slice(0, 1),
      seen: complete.seen?.slice(0, 1)
    }
    const merged = mergeScan(previous, complete)!
    expect(merged.offers).toHaveLength(2)
    expect(mergeScan(merged, complete)).toBeUndefined()
  })
})
