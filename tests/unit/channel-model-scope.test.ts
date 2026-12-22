import { describe, expect, it } from 'vitest'
import type { Contact, Message } from '../../src/shared/types'
import {
  collect,
  defaultRule,
  extractOffers,
  buildCollector,
  mergeScan,
  offerHistory,
  type Rule
} from '../../src/renderer/src/features/channels/quotes'
import {
  allModels,
  onlyModels,
  modelKey,
  scopes
} from '../../src/renderer/src/features/channels/catalog'
import {
  describeTerm,
  modelMatcher,
  modelTerms,
  normalizeScope
} from '../../src/renderer/src/features/channels/modelScope'
import { blankResource, makeComparator } from '../../src/renderer/src/features/channels/comparison'
const group = { md5: 'demo', m_nsNickName: '演示' } as Contact
const ad =
  'DeepSeek-V3.2 官转6折，DS-R1 自部署5折，KimiK2.5 号池4折，SD2.5 官转3折，Seedance 2.5 Pro 自部署7折，Seedance 2.0 自部署8折，GLM 5.3 原厂7折'
const message = {
  id: 'm1',
  type: 'text',
  content: ad,
  createTime: 500,
  senderId: 'same'
} as Message
const base = { ...blankResource, id: 'r1', model: 'sd2.5', channel: '官转', discount: '5折' }
const limited = { ...defaultRule, scope: onlyModels }
function names(rule: Rule, content = ad): string[] {
  return collect(group, [{ ...message, content }], rule, [base]).flatMap((l) =>
    l.offers.map((o) => o.model)
  )
}
describe('简化模型采集范围', () => {
  it('新规则默认全部，关注和添加成本均不缩小采集', () => {
    expect(defaultRule.scope).toBe(allModels)
    expect(names({ ...defaultRule, custom: 'kimi' })).toHaveLength(7)
    expect(names({ ...limited, custom: 'DeepSeek，kimi，sd2.5' })).toEqual([
      'DeepSeek V3.2',
      'DeepSeek R1',
      'Kimi K2.5',
      'Seedance 2.5',
      'Seedance 2.5 Pro'
    ])
    expect(names({ ...limited, custom: 'deepseek', channelTypes: ['自部署'] })).toEqual([
      'DeepSeek R1'
    ])
    expect(names({ ...limited, custom: 'KIMI', withResources: true })).toEqual([
      'Kimi K2.5',
      'Seedance 2.5',
      'Seedance 2.5 Pro'
    ])
    expect(names({ ...limited, custom: 'DeepSeek，Kimi' }, 'GLM 官转4折')).toEqual([])
  })
  it('品牌模糊匹配包含紧凑写法、版本、子系列和自定义品牌', () => {
    const text =
      'deepseekV4-Flash 官转5折，DSR1-0528 自部署6折，DeepSeek Chat 号池3折，Kimi-K2-Thinking 5折，Kimi 3.1pro 6折，Nova+ 2.1原厂6折'
    expect(names({ ...limited, custom: 'deep，kimi，Nova+' }, text)).toEqual([
      'DeepSeek V4-Flash',
      'DeepSeek R1-0528',
      'DeepSeek Chat',
      'Kimi K2-Thinking',
      'Kimi 3.1pro',
      'Nova+ 2.1'
    ])
    expect(
      names({ ...limited, custom: 'openai' }, 'GPT-5 4折，Sora 2 官转5折，Kimi K2 7折')
    ).toEqual(['GPT 5', 'Sora 2'])
    expect(modelTerms('DeepSeek kimi，SD2.5；Seedance 2.5、Kimi K2')).toEqual([
      'DeepSeek',
      'kimi',
      'Seedance 2.5',
      'Kimi K2'
    ])
    expect(modelTerms('sd2.5 = Seedance 2.5')).toEqual(['Seedance 2.5'])
    expect(
      names(
        { ...limited, custom: '阿里云' },
        'Qwen 3 阿里云官转4折，Wan 3.0 自部署5折，Kimi K2 6折'
      )
    ).toEqual(['Qwen 3', 'Wan 3.0'])
    expect(describeTerm('DS')).toBe('DeepSeek 全系列')
    expect(describeTerm('sd2.5')).toBe('Seedance 2.5')
  })
  it('缩写双向匹配，避免数字串号、无关的英文单词和品牌间串价', () => {
    for (const text of [
      'sd2.5',
      'ＳＤ２．５',
      'SD-2.5',
      'sd 2.5',
      'Seedance_2.5',
      'Seedance 2.5'
    ]) {
      expect(names({ ...limited, custom: 'Seedance 2.5' }, text + ' 官转5折')).toEqual([
        'Seedance 2.5'
      ])
    }
    expect(
      names(
        { ...limited, custom: 'sd2.5' },
        'SD2.50 官转5折，SD2.51 官转5折，SD2.6 官转5折，USD2.5 官转4折'
      )
    ).toEqual([])
    expect(
      names({ ...limited, custom: 'minmax,wan' }, 'MiniMax M4 官转6折，Wan 3.0 4折，万相3.1 6折')
    ).toEqual(['MiniMax M4', 'Wan 3.0', 'Wan 3.1'])
    expect(modelMatcher(['Kimi K2'], [])('Kimi K20')).toBe(false)
    expect(modelMatcher(['Nova'], [])('Novartis 2')).toBe(false)
    expect(modelMatcher(['Kimi'], [])('Kimi K2.6')).toBe(true)
    expect(modelKey('sd2.5')).toBe(modelKey('Seedance 2.5'))
    expect(modelKey('sdxl')).toBe('sdxl')
  })
  it('比价按型号精确匹配，版本变体没有共享底价，旧缩写历史不重复采集', () => {
    const compare = makeComparator([base])
    const [plain, pro] = extractOffers('Seedance 2.5 官转4折，sd2.5 Pro 官转4折')
    expect(compare(plain).gap).toBe(1)
    expect(compare(pro).base).toBeUndefined()
    const [row] = collect(group, [{ ...message, content: 'sd2.5 官转4折' }], defaultRule)
    const original = {
      ...row,
      seen: [JSON.stringify(['sd2.5', '官转', '', '4折'])],
      offers: [{ ...plain, model: 'sd2.5' }]
    }
    expect(mergeScan(original, row)).toBeUndefined()
    expect(offerHistory([original, { ...row, id: 'm2' }]).size).toBe(1)
    expect(
      makeComparator([{ ...base, model: 'DeepSeek' }])(extractOffers('DeepSeek V4 官转3折')[0]).base
    ).toBeUndefined()
  })
  it('旧的四种模式迁移时保留选择和词典，词典本身不扩大采集', () => {
    const old = {
      ...defaultRule,
      scope: scopes[0],
      brands: 'MiniMax，DeepSeek，GLM',
      custom: 'Kimi',
      excludedModels: ['sd2.5']
    }
    expect(names(old)).toEqual(['Kimi K2.5'])
    expect(normalizeScope(old, [base])).toMatchObject({ scope: onlyModels, withResources: true })
    expect(names({ ...old, scope: scopes[1], excludedModels: [] })).toEqual([
      'Seedance 2.5',
      'Seedance 2.5 Pro'
    ])
    expect(names({ ...old, scope: scopes[2] })).toEqual(['Kimi K2.5'])
    expect(normalizeScope({ ...old, scope: undefined, custom: '' }, []).scope).toBe(allModels)
    expect(names({ ...old, scope: scopes[3] })).toHaveLength(7)
    const [selected] = buildCollector({ ...limited, custom: 'Kimi' })(group, [message])
    const [more] = buildCollector({ ...limited, custom: 'Kimi,DeepSeek' })(group, [message])
    expect(mergeScan(selected, more)?.offers).toHaveLength(3)
  })
})
