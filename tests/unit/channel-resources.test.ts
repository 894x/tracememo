import { describe, it, expect } from 'vitest'
import {
  blankResource,
  costDiscount,
  discountNumber,
  byAdvantage,
  makeComparator,
  updateResources
} from '../../src/renderer/src/features/channels/comparison'
import {
  collect,
  defaultRule,
  mergeScan,
  extractOffers
} from '../../src/renderer/src/features/channels/quotes'
import { scopes } from '../../src/renderer/src/features/channels/catalog'
import {
  exportSheet,
  planImport,
  readSheet,
  exportRows
} from '../../src/renderer/src/features/channels/resourceFiles'
import type { Contact, Message } from '../../src/shared/types'
const base = {
  ...blankResource,
  model: 'MiniMax M4',
  channel: '官转',
  region: '海外',
  supplier: '甲',
  discount: '7.8折',
  aliases: '小麦四'
}
const quote = { model: 'minimax-m4', channel: '海外版官转', tier: '', discount: '65折' }
const group = { md5: 'test', type: 'group', m_nsNickName: '测试群' } as Contact
const msg = {
  id: 'fixture',
  type: 'text',
  content: '小麦四 海外官转65折，MiniMax M4自部署4折，GPT-5官转7折，GLM5.3官转8折'
} as Message
describe('本地成本比价', () => {
  it('同条件最低有效成本，手动指定优先并保留价格历史', () => {
    const rows = updateResources(
      [],
      [
        base,
        { ...base, supplier: '乙', discount: '0.7倍' },
        { ...base, supplier: '丙', enabled: false, discount: '3折' }
      ]
    )
    expect(makeComparator(rows)(quote).gap).toBe(0.5)
    const preferred = updateResources(rows, [{ ...rows[0], preferred: true, discount: '80%' }])
    expect(preferred[0].history.map((h) => h.discount)).toEqual(['8折', '7.8折'])
    expect(makeComparator(preferred)({ ...quote, model: '小麦四' })).toMatchObject({
      gap: 1.5,
      saving: 0.1875
    })
    const next = updateResources(preferred, [{ ...preferred[1], preferred: true }])
    expect(next[0].preferred).toBe(false)
    expect(makeComparator(next)(quote).base?.supplier).toBe('乙')
  })
  it('纯数字按折数处理，编辑和导入时兼容旧单位', () => {
    for (const raw of ['7.8', '7.8折', '78折', '78%', '0.78倍', '７．８']) {
      expect(costDiscount(raw)).toBe('7.8折')
      expect(discountNumber(raw)).toBe('7.8')
    }
    expect(discountNumber('7.')).toBe('7.')
    expect(costDiscount('0.78')).toBe('0.78折')
    expect(costDiscount('10')).toBe('10折')
    for (const raw of ['0', '-1', '', '11', '78', '7.8折折', '错误', '1e2'])
      expect(costDiscount(raw)).toBeNull()
    const old = { ...base, id: 'old', discount: '78%', history: [{ at: 1, discount: '78%' }] }
    expect(updateResources([old], [{ ...old, discount: '7.8' }])[0].history).toEqual(old.history)
  })
  it('比价使用型号、类型和地区，保留历史名称识别', () => {
    expect(() => updateResources([base], [{ ...base, model: 'MiniMax M5' }])).toThrow('名称冲突')
    expect(makeComparator([base])({ ...quote, tier: 'Pro', basis: '输入价' }).gap).toBe(1.3)
    const compare = makeComparator([base])
    for (const change of [
      { model: 'MiniMax M5' },
      { channel: '海外自部署' },
      { channel: '国内官转' },
      { channel: '官转' },
      { channel: '' },
      { discount: '面议' }
    ])
      expect(compare({ ...quote, ...change }).gap).toBeUndefined()
  })
  it('价差降序，平价高价及待确认都保留', () => {
    const compare = makeComparator([base])
    const rows = ['7.8折', '面议', '90%', '0.6倍', '75折']
      .map((discount) => compare({ ...quote, discount }))
      .sort((a, b) => byAdvantage(a, b))
    expect(rows.map((r) => r.label)).toEqual([
      '低1.8折',
      '低0.3折',
      '持平',
      '高1.2折',
      '价格待确认'
    ])
  })
  const legacyRule = { ...defaultRule, scope: undefined }
  it('旧规则按报价过滤，自定义扩展、别名和取消关注生效', () => {
    const scan = (options = {}): string[] | undefined =>
      collect(group, [msg], { ...legacyRule, ...options }, [base])[0]?.offers.map((o) => o.model)
    expect(scan()).toEqual(['小麦四', 'MiniMax M4'])
    expect(scan({ custom: 'GPT-5' })).toEqual(['小麦四', 'MiniMax M4', 'GPT 5'])
    expect(scan({ scope: scopes[1], custom: 'GPT-5', channelTypes: ['官转'] })).toEqual(['小麦四'])
    expect(scan({ scope: scopes[2], custom: 'GLM 5.3' })).toEqual(['GLM 5.3'])
    expect(scan({ scope: scopes[3] })).toHaveLength(4)
    expect(scan({ excludedModels: ['minimaxm4'] })).toBeUndefined()
    expect(collect(group, [msg], legacyRule, [{ ...base, track: false }])).toHaveLength(0)
    expect(collect(group, [msg], legacyRule, [{ ...base, enabled: false }])).toHaveLength(0)
  })
  it('号池支持独立识别、筛选和比价，旧渠道保持原类型', () => {
    const message = {
      ...msg,
      content: 'MiniMax M4 海外号池6.5折，MiniMax M4 直连8折，MiniMax M4 代理7折'
    }
    expect(extractOffers(message.content).map((o) => o.channel)).toEqual([
      '海外号池',
      '直连',
      '代理'
    ])
    const pool = { ...base, channel: '号池' }
    const [listing] = collect(group, [message], { ...defaultRule, channelTypes: ['号池'] }, [pool])
    expect(listing.offers).toHaveLength(1)
    expect(makeComparator([pool])(listing.offers[0]).gap).toBe(1.3)
    expect(makeComparator([base])(listing.offers[0]).gap).toBeUndefined()
  })
  it('补采追加同一消息新型号，保留已编辑或删除的旧报价', () => {
    const old = collect(group, [msg], legacyRule, [base])[0]
    const incoming = collect(group, [msg], { ...legacyRule, custom: 'GPT-5' }, [base])[0]
    old.offers = [{ ...old.offers[0], discount: '5折', verified: true }]
    const merged = mergeScan(old, incoming)!
    expect(merged.offers.map((o) => o.discount)).toEqual(['5折', '7折'])
    expect(mergeScan(merged, incoming)).toBeUndefined()
    expect(mergeScan({ ...old, offers: [], seen: undefined }, incoming)).toBeUndefined()
  })
  it('自定义型号及渠道按字面匹配，标准版本不串号', () => {
    const r = { ...base, model: 'Nova+', channel: '渠道(A)' }
    expect(extractOffers('Nova+ 渠道(A) 5折', '', [r])[0]).toMatchObject({
      model: 'Nova+',
      channel: r.channel
    })
    expect(
      collect(group, [{ ...msg, content: 'MiniMax M40官转5折' }], legacyRule, [base])
    ).toHaveLength(0)
  })
  it('三列模板与旧模板均可导入，精简后的重导保留原设置', () => {
    const mini = [
      ['模型名称', '资源类型', '拿货折扣'],
      ['MiniMax M4', '官转', '7.8']
    ]
    expect(planImport(mini, []).resources[0]).toMatchObject({
      discount: '7.8折',
      track: true,
      preferred: false,
      enabled: true
    })
    const legacy = [
      [
        '模型名称',
        '资源类型',
        '地区',
        '拿货折扣',
        '供应商',
        '档位',
        '计价依据',
        '别名',
        '启用',
        '参与采集',
        '指定基准'
      ],
      ['MiniMax M4', '官转', '海外', '78%', '甲', 'A', '输入价', '小麦四', '是', '否', '是']
    ]
    const old = { ...base, id: 'old', tier: 'A', basis: '输入价', track: false, preferred: true }
    expect(planImport(legacy, []).resources[0]).toMatchObject({ discount: '7.8折', track: false })
    const rows = exportRows([old])
    expect(rows[0]).toEqual([
      '模型名称',
      '资源类型',
      '地区',
      '拿货折扣',
      '供应商',
      '启用',
      '参与采集',
      '指定基准'
    ])
    expect(rows[1][3]).toBe('7.8')
    expect(planImport([rows[0], rows[1].slice(0, 5)], [old]).resources[0]).toMatchObject(old)
    const previous = [old, { ...old, id: 'other', tier: 'B' }]
    expect(() => planImport(rows, previous)).toThrow('重复')
    expect(makeComparator(previous)(quote).label).toBe('基准冲突')
    expect(planImport(mini, previous).resources).toHaveLength(3)
  })
  it('下载的 Excel 模板只解析空白首表，支持纯数字及百分比', async () => {
    const { default: Excel } = await import('exceljs')
    const wb = new Excel.Workbook()
    const blob = await exportSheet([], 'xlsx')
    expect(await readSheet(new File([blob], '模板.xlsx'))).toEqual(exportRows([]))
    await wb.xlsx.load(await blob.arrayBuffer())
    expect(wb.worksheets[1].name).toContain('示例')
    const sheet = wb.worksheets[0]
    sheet.getRow(2).values = ['MiniMax M4', '官转', '海外', 7.8]
    sheet.getRow(4).values = ['DeepSeek V3.2', '自部署', '国内', 0.35]
    sheet.getCell('D4').numFmt = '0%'
    const plan = planImport(
      await readSheet(new File([await wb.xlsx.writeBuffer()], '填写.xlsx')),
      []
    )
    expect(plan.resources.map((r) => r.discount)).toEqual(['7.8折', '3.5折'])
  })
  it.each(['xlsx', 'csv'] as const)('%s 导出、读取、更新和校验', async (format) => {
    const r = { ...base, supplier: '甲,乙"测试"' }
    const blob = await exportSheet([r], format)
    const rows = await readSheet(new File([blob], '成本.' + format))
    const plan = planImport(rows, [])
    expect(plan.added).toBe(1)
    expect(plan.resources[0]).toMatchObject({ supplier: r.supplier, discount: r.discount })
    const updated = planImport(exportRows([{ ...r, discount: '7折' }]), plan.resources)
    expect(updated.updated).toBe(1)
    expect(updated.resources[0].history).toHaveLength(2)
    expect(() => planImport([...rows, rows[1]], [])).toThrow('重复')
    expect(() => planImport([rows[0], ['ABC', '官转', '', '0']], [])).toThrow('第 2 行')
  })
})
