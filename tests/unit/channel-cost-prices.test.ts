import { describe, it, expect } from 'vitest'
import {
  blankResource,
  makeComparator,
  updateResources,
  fromQuote
} from '../../src/renderer/src/features/channels/comparison'
import {
  exportSheet,
  readSheet,
  planImport
} from '../../src/renderer/src/features/channels/resourceFiles'
import { extractOffers, type Quote } from '../../src/renderer/src/features/channels/quotes'
const r = {
  ...blankResource,
  model: 'Seedance 2.5',
  channel: '官转',
  supplier: '甲',
  preferred: true
}
const rows = updateResources(
  [],
  ['7.8', '¥0.52/秒', '¥12/次', '$0.33/秒', '0.5/秒'].map((discount) => ({ ...r, discount }))
)
describe('资源库计费条件', () => {
  it('折扣、每秒、每次、币种和分辨率各自独立', () => {
    const list = updateResources(rows, [{ ...r, tier: '720P', discount: '0.6元/秒' }])
    expect(list.filter((c) => c.preferred)).toHaveLength(6)
    const compare = makeComparator(list)
    const [offer] = extractOffers('SD2.5 官转 720P ¥0.4/秒')
    expect(compare(offer)).toMatchObject({ label: '低0.2元/秒', base: { tier: '720P' } })
    expect(compare({ ...offer, tier: '480P' }).gap).toBeUndefined()
    expect(compare({ ...offer, tier: '', discount: '¥10/次' }).label).toBe('低2元/次')
    expect(compare({ ...offer, tier: '', discount: '¥10/条' }).gap).toBeUndefined()
    expect(compare({ ...offer, tier: '', discount: '0.4/s' }).label).toBe('低0.1/秒')
    expect(compare({ ...offer, tier: '', discount: '$0.43/秒' }).label).toBe('高0.1美元/秒')
    const proposed = fromQuote(
      list,
      { ...offer, source: { sender: '甲' } } as Quote,
      compare(offer)
    )
    expect(proposed.id).toBe(list[5].id)
    expect(updateResources(list, [proposed])[5].history).toHaveLength(2)
  })
  it.each(['csv', 'xlsx'] as const)('混合成本可 %s 往返', async (format) => {
    const blob = await exportSheet(rows, format)
    const imported = planImport(await readSheet(new File([blob], 'test.' + format)), rows)
    expect(imported.added).toBe(0)
    expect(imported.updated).toBe(5)
    expect(imported.resources.map((r) => r.discount)).toEqual(rows.map((r) => r.discount))
  })
  it('导入计价方式和单位必须一致', () => {
    const header = ['模型名称', '资源类型', '拿货价', '计价方式', '分辨率']
    expect(
      planImport([header, ['SD2.5', '官转', '0.35', '按秒', '720p']], []).resources[0]
    ).toMatchObject({ tier: '720P', discount: '¥0.35/秒' })
    for (const value of ['-1', '0', '2元/次', '2折'])
      expect(() => planImport([header, ['SD2.5', '官转', value, '按秒']], [])).toThrow('第 2 行')
  })
})
