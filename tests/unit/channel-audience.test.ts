import { describe, it, expect } from 'vitest'
import type { Contact } from '../../src/shared/types'
import {
  audienceTargets,
  amendChoice,
  emptyChoice,
  toggleAudience,
  deliveryBatches,
  planPromotion,
  createTask
} from '../../src/renderer/src/features/channels/promotions'
import { restoreBook, exportBook } from '../../src/renderer/src/features/channels/channelData'
import { defaultRule } from '../../src/renderer/src/features/channels/quotes'
import { isPromotionContact } from '../../src/shared/channel-promotion'
const groups = [
  { id: '1', name: '甲', ids: ['a', 'b'] },
  { id: '2', name: '乙', ids: ['b', 'c'] }
]
const list: Contact[] = ['a', 'b', 'c'].map((id, i) => ({
  md5: id,
  m_nsUsrName: i === 1 ? 'g@chatroom' : id,
  m_nsNickName: id,
  type: i === 1 ? 'group' : 'user'
}))
describe('推广名单', () => {
  it('去重后临时排除，取消某组后仍保留另一组的排除项', () => {
    const both = toggleAudience(toggleAudience(emptyChoice, groups[0], groups), groups[1], groups)
    const union = audienceTargets(both, groups)
    expect(union.duplicates).toBe(1)
    expect(union.ids.size).toBe(3)
    const removed = amendChoice(both, union.members, ['b'], false)
    expect([...audienceTargets(removed, groups).ids]).toEqual(['a', 'c'])
    const second = toggleAudience(removed, groups[0], groups)
    expect([...audienceTargets(second, groups).ids]).toEqual(['c'])
    expect(groups[0].ids).toEqual(['a', 'b'])
  })
  it('排除自身、服务号和系统会话，待办不重复，已发送提示', () => {
    expect(list.map((c) => isPromotionContact(c, 'a'))).toEqual([false, true, true])
    for (const id of ['gh_demo', 'filehelper', 'demo@qy_g', 'fmessage'])
      expect(isPromotionContact({ ...list[0], m_nsUsrName: id })).toBe(false)
    const tasks = list.slice(0, 2).map((c) => ({ ...createTask(c, '文案'), batchId: 'batch' }))
    tasks[0].state = 'sent'
    expect(planPromotion(list, '文案', tasks)).toEqual({
      targets: [list[0], list[2]],
      skipped: 1,
      repeated: 1
    })
    expect(deliveryBatches([...tasks, createTask(list[2], '文案')])).toHaveLength(2)
  })
  it('备份恢复分组和模板，未完成任务必须核对，旧备份不需要分组字段', () => {
    const old = {
      format: 'TraceMemo.channels',
      version: 1,
      account: 'demo',
      rule: defaultRule,
      people: [],
      listings: [],
      resources: [],
      tasks: [],
      templates: [],
      logs: []
    }
    const book = restoreBook(JSON.stringify(old), 'demo')
    expect(book.audiences).toEqual([])
    const copy = restoreBook(
      exportBook(
        {
          ...book,
          audiences: groups,
          textTemplates: ['文案'],
          tasks: [{ ...createTask(list[0], '文案'), kind: 'custom' }]
        },
        'demo'
      ),
      'demo'
    )
    expect(copy.audiences).toEqual(groups)
    expect(copy.textTemplates).toEqual(['文案'])
    expect(copy.tasks[0].state).toBe('uncertain')
    expect(() =>
      restoreBook(
        JSON.stringify({ ...old, audiences: [{ id: 'i', name: '重复', ids: ['a', 'a'] }] }),
        'demo'
      )
    ).toThrow()
  })
})
