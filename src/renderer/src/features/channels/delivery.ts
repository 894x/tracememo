import type { PromotionTask } from './promotions'

export const defaultLimits = { seconds: 2, batch: 10, restMinutes: 3, daily: 30 }
export type SendLimits = typeof defaultLimits
export const limitFields = [
  { key: 'seconds', label: '发送间隔（秒）', min: 1, max: 3600, unit: '秒' },
  { key: 'batch', label: '每轮会话数', min: 1, max: 100, unit: '个' },
  { key: 'restMinutes', label: '轮间休息（分钟）', min: 1, max: 120, unit: '分钟' },
  { key: 'daily', label: '每日尝试上限', min: 1, max: 1000, unit: '次' }
] as const
export function validLimits(value: SendLimits): boolean {
  return limitFields.every(
    ({ key, min, max }) => Number.isInteger(value?.[key]) && value[key] >= min && value[key] <= max
  )
}
export function limitsFor(value?: Partial<SendLimits>): SendLimits {
  // Older account settings have no round break. Keep explicitly saved limits.
  const limits = { ...defaultLimits, ...value }
  return validLimits(limits) ? limits : defaultLimits
}

// Use the saved task results so pausing or reloading does not reset the round.
export function nextDelivery(
  task: PromotionTask,
  tasks: PromotionTask[],
  last: number,
  limits: SendLimits
): { due: number; resting: boolean } {
  let sent = 0,
    completedAt = 0
  if (task.batchId) {
    for (const row of tasks) {
      if (row.batchId !== task.batchId || row.state !== 'sent') continue
      sent++
      completedAt = Math.max(completedAt, row.updatedAt)
    }
  }
  const next = last + limits.seconds * 1000
  const restEnd =
    sent > 0 && sent % limits.batch === 0 ? completedAt + limits.restMinutes * 60_000 : 0
  return { due: Math.max(next, restEnd), resting: restEnd > next }
}

export function deliveryCountdown(seconds: number, resting: boolean): string {
  if (!resting) return '等待 ' + seconds + ' 秒'
  return (
    '轮间休息 ' +
    Math.floor(seconds / 60) +
    ':' +
    String(seconds % 60).padStart(2, '0') +
    ' 后自动继续'
  )
}
export function dayStart(at: number): number {
  return new Date(at).setHours(0, 0, 0, 0)
}
export const deliveryLabels = {
  sending: '发送中',
  sent: '已发送',
  failed: '失败',
  uncertain: '待核对',
  dismissed: '确认未发'
}
export interface Delivery {
  taskId: string
  at: number
  end: number
  state: keyof typeof deliveryLabels
  method: 'external' | 'assisted' | 'manual'
  user: boolean
  checked?: boolean
  error?: string
}

function entry(t: PromotionTask, state: Delivery['state']): Delivery {
  return {
    taskId: t.id,
    at: t.updatedAt,
    end: t.updatedAt,
    user: t.recipientType === 'user',
    method: t.automatic ? (t.mode ?? 'assisted') : 'manual',
    state,
    error: t.error
  }
}
export function readDeliveries(tasks: PromotionTask[], saved?: Delivery[]): Delivery[] {
  if (saved)
    return saved.map((r) =>
      r.state === 'sending' ? { ...r, state: 'uncertain', error: '上次发送中断，请核对微信' } : r
    )
  return tasks
    .flatMap((t) =>
      t.state === 'sending'
        ? [entry(t, 'uncertain')]
        : t.state === 'sent' || t.state === 'uncertain' || (t.state === 'failed' && t.automatic)
          ? [entry(t, t.state)]
          : []
    )
    .sort((a, b) => b.at - a.at)
}

// Replace the in-flight entry atomically with its result. Retrying creates a new entry.
export function recordDeliveries(records: Delivery[], updates: PromotionTask[]): Delivery[] {
  let next = records
  for (const t of updates) {
    if (t.state === 'sending') {
      next = [entry(t, 'sending'), ...next]
      continue
    }
    const idx = next.findIndex((r) => r.taskId === t.id)
    const last = next[idx]
    if (last?.state === 'sending') {
      if (t.state === 'sent' || t.state === 'failed' || t.state === 'uncertain') {
        next = next.slice()
        next[idx] = { ...last, end: t.updatedAt, state: t.state, error: t.error }
      } else next = next.filter((r) => r !== last)
    } else if (last?.state === 'uncertain' && (t.state === 'sent' || t.state === 'queued')) {
      next = next.slice()
      next[idx] = {
        ...last,
        state: t.state === 'sent' ? 'sent' : 'dismissed',
        checked: true,
        error: undefined
      }
    } else if (t.state === 'sent' && last?.state !== 'sent') {
      next = [entry(t, 'sent'), ...next]
    }
  }
  if (next === records || next.length <= 5000) return next
  const today = dayStart(Date.now())
  return next.filter((r, i) => i < 5000 || r.at >= today)
}
export function usage(records: Delivery[], now: number): { used: number; last: number } {
  const today = dayStart(now)
  let used = 0,
    last = 0
  for (const r of records) {
    last = Math.max(last, r.end)
    if (r.at >= today && r.method !== 'manual') used++
  }
  return { used, last }
}

export function duplicateToday(task: PromotionTask, tasks: PromotionTask[], now: number): boolean {
  const today = dayStart(now)
  return tasks.some(
    (t) =>
      t.username === task.username &&
      t.content.trim() === task.content.trim() &&
      ((t.state === 'sent' && t.updatedAt >= today) ||
        (t.id !== task.id && ['sending', 'uncertain', 'copied'].includes(t.state)))
  )
}

export function waitForDelivery(
  due: number,
  signal: AbortSignal,
  tick: (seconds: number) => void
): Promise<boolean> {
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout>
    const finish = (ok: boolean): void => {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      resolve(ok)
    }
    const cancel = (): void => finish(false)
    const step = (): void => {
      if (signal.aborted) return cancel()
      const remaining = due - Date.now()
      if (remaining <= 0) return finish(true)
      timer = setTimeout(step, Math.min(1000, remaining))
      tick(Math.ceil(remaining / 1000))
    }
    signal.addEventListener('abort', cancel, { once: true })
    step()
  })
}
