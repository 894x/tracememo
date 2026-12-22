import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  usage,
  dayStart,
  waitForDelivery,
  limitsFor,
  defaultLimits,
  nextDelivery,
  deliveryCountdown,
  duplicateToday,
  readDeliveries,
  recordDeliveries
} from '../../src/renderer/src/features/channels/delivery'
import type { PromotionTask } from '../../src/renderer/src/features/channels/promotions'

const now = new Date(2026, 9, 12, 14, 15, 10).getTime()
const task: PromotionTask = {
  id: 'a',
  username: 'demo',
  groupName: '示例',
  groupId: '1',
  content: '示例',
  recipientType: 'user',
  state: 'sending',
  createdAt: now,
  updatedAt: now,
  automatic: true
}
afterEach(() => {
  vi.useRealTimers()
})
describe('推广发送管理', () => {
  it('非法间隔与上限恢复默认值', () => {
    expect(limitsFor({ seconds: 0, batch: 1, daily: 30 })).toEqual(defaultLimits)
    expect(limitsFor({ seconds: 300, batch: 1.5, daily: 30 })).toEqual(defaultLimits)
    expect(limitsFor({ seconds: 120, batch: 2, daily: 10 }).seconds).toBe(120)
  })
  it('旧账号保留自定义间隔和每日上限，新增轮间休息默认三分钟', () => {
    expect(limitsFor()).toEqual({ seconds: 2, batch: 10, restMinutes: 3, daily: 30 })
    expect(limitsFor({ seconds: 45, batch: 2, daily: 9 })).toEqual({
      seconds: 45,
      batch: 2,
      restMinutes: 3,
      daily: 9
    })
    expect(limitsFor({ restMinutes: 0 })).toEqual(defaultLimits)
  })
  it('只统计同一任务成功的会话，第十个和第二十个会话后用轮间休息替代短间隔', () => {
    const current = { ...task, batchId: 'job' }
    const rows = Array.from({ length: 20 }, (_, i) => ({
      ...current,
      id: 't' + i,
      state: 'sent' as const,
      recipientType: i % 2 ? ('user' as const) : ('group' as const)
    }))
    for (const n of [0, 1, 9, 10, 11, 19, 20]) {
      const others: PromotionTask[] = [
        { ...current, state: 'failed' },
        { ...current, batchId: 'other', state: 'sent' },
        { ...current, state: 'queued' }
      ]
      const resting = n === 10 || n === 20
      expect(nextDelivery(current, [...rows.slice(0, n), ...others], now, defaultLimits)).toEqual({
        due: now + (resting ? 180000 : 2000),
        resting
      })
    }
    const custom = { seconds: 4, batch: 2, restMinutes: 5, daily: 50 }
    expect(nextDelivery(current, rows.slice(0, 2), now + 20000, custom).due).toBe(now + 300000)
    expect(nextDelivery(current, rows.slice(0, 2), now + 330000, custom).due).toBe(now + 334000)
    expect(deliveryCountdown(179, true)).toContain('2:59')
  })
  it('失败重试按次计入，人工核对只修正原记录，跨日保留上次结束时间', () => {
    let rows = recordDeliveries([], [task])
    rows = recordDeliveries(rows, [
      { ...task, state: 'failed', error: '示例错误', updatedAt: now + 3000 }
    ])
    rows = recordDeliveries(rows, [{ ...task, updatedAt: now + 63000 }])
    rows = recordDeliveries(rows, [{ ...task, updatedAt: now + 67000, state: 'uncertain' }])
    rows = recordDeliveries(rows, [
      { ...task, updatedAt: now + 70000, state: 'sent', automatic: false }
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ checked: true, state: 'sent', user: true, method: 'assisted' })
    expect(rows[1].error).toBe('示例错误')
    expect(usage(rows, now + 70000)).toEqual({ used: 2, last: now + 67000 })
    expect(usage(rows, now + 86400000)).toEqual({ used: 0, last: now + 67000 })
    expect(
      usage(recordDeliveries(rows, [{ ...task, id: 'b', state: 'sent', automatic: false }]), now)
    ).toMatchObject({ used: 2 })
  })
  it('中断转待核对，旧任务迁移，按本地自然日拦截重复', () => {
    const rows = readDeliveries([task])
    expect(rows[0].state).toBe('uncertain')
    expect(readDeliveries([], recordDeliveries([], [task]))[0].state).toBe('uncertain')
    expect(recordDeliveries(rows, [{ ...task, state: 'queued' }])[0].state).toBe('dismissed')
    const sent = { ...task, id: 'old', state: 'sent' } as const
    expect(duplicateToday(task, [sent], now)).toBe(true)
    expect(duplicateToday(task, [{ ...sent, updatedAt: dayStart(now) - 1 }], now)).toBe(false)
    expect(duplicateToday(task, [{ ...sent, username: 'friend' }], now)).toBe(false)
    expect(duplicateToday(task, [{ ...sent, state: 'uncertain' }], now)).toBe(true)
  })
  it('倒计时不会提前结束，暂停时清除定时器', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(now)
    const abort = new AbortController()
    const tick = vi.fn()
    const ready = waitForDelivery(now + 60000, abort.signal, tick)
    vi.advanceTimersByTime(59999)
    expect(tick).toHaveBeenLastCalledWith(1)
    vi.advanceTimersByTime(1)
    expect(await ready).toBe(true)
    const next = waitForDelivery(now + 120000, abort.signal, tick)
    abort.abort()
    expect(await next).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})
