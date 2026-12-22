import { useCallback, useEffect, useRef, useState, useMemo } from 'react'
import type { Contact } from '../../../../shared/types'
import { isRelevantMessageMonitorEvent } from '../../utils/message-monitor'
import type { Resource } from './catalog'
import { normalizeScope } from './modelScope'
import { scanWindows, reviewSize } from './monitor'
import {
  buildCollector,
  emptyCounts,
  offerHistory,
  updateHistory,
  mergeScan,
  scanRange,
  defaultRule,
  type Listing,
  type FollowUp,
  type Rule
} from './quotes'
import type { PromotionTask } from './promotions'

import { displayContactName } from '../../../../shared/contact-name'
import { exportBook, scanSignature, type Book, type ScanLog } from './channelData'
import { makeComparator } from './comparison'
import { eligible } from './pricing'
import { useToast } from '../../components/ui'
import { parseLargePage } from './parsePage'
import { readDeliveries, recordDeliveries } from './delivery'
export type Change = {
  deliveries?: Book['deliveries']
  excludedRecipients?: string[]
  sendLimits?: Book['sendLimits']
  audiences?: Book['audiences']
  textTemplates?: string[]
  removeTasks?: string[]
  templates?: string[]
  logs?: ScanLog[]
  backupDays?: number
  backupAt?: number
  replace?: Book
  resources?: Resource[]
  tasks?: PromotionTask[]
  removeTask?: string
  listings?: Listing[]
  follow?: { id: string; value: FollowUp }
  rule?: Rule
  lastScan?: number
  checkpoints?: Record<string, number>
}

function openBook(account: string, onBlocked: () => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('tracememo-channels:' + account, 2)
    req.onupgradeneeded = (event) => {
      if (event.oldVersion < 1) {
        req.result.createObjectStore('listings', { keyPath: 'id' })
        req.result.createObjectStore('people', { keyPath: 'id' })
        req.result.createObjectStore('settings')
      }
      const tasks = req.result.createObjectStore('tasks', { keyPath: 'id' })
      tasks.createIndex('pending', ['pendingGroup', 'content'], { unique: true })
    }
    req.onerror = () => reject(req.error)
    req.onblocked = onBlocked
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close()
      resolve(req.result)
    }
  })
}

function readBook(db: IDBDatabase): Promise<Book> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['listings', 'people', 'settings', 'tasks'])
    const extra = [
      'logs',
      'templates',
      'backupDays',
      'backupAt',
      'audiences',
      'textTemplates',
      'sendLimits',
      'deliveries',
      'excludedRecipients'
    ].map((k) => tx.objectStore('settings').get(k))
    const tasks = tx.objectStore('tasks').getAll()
    const listings = tx.objectStore('listings').getAll()
    const people = tx.objectStore('people').getAll()
    const resources = tx.objectStore('settings').get('resources')
    const rule = tx.objectStore('settings').get('rule')
    const last = tx.objectStore('settings').get('lastScan')
    const checkpoints = tx.objectStore('settings').get('monitorCheckpoints')
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () =>
      resolve({
        logs: extra[0].result ?? [],
        templates: extra[1].result ?? [],
        backupDays: extra[2].result ?? 0,
        backupAt: extra[3].result ?? 0,
        audiences: extra[4].result ?? [],
        textTemplates: extra[5].result ?? [],
        sendLimits: extra[6].result,
        deliveries: readDeliveries(tasks.result, extra[7].result),
        excludedRecipients: extra[8].result ?? [],
        history: offerHistory(listings.result),
        tasks: (tasks.result as PromotionTask[])
          .map(
            (row): PromotionTask =>
              row.state === 'sending'
                ? { ...row, state: 'uncertain', error: '上次发送中断，请先核对微信记录。' }
                : row
          )
          .sort((a, b) => b.createdAt - a.createdAt),
        listings: new Map(listings.result.map((row) => [row.id, row])),
        people: new Map(people.result.map((row) => [row.id, row.value])),
        resources: resources.result ?? [],
        rule: normalizeScope(rule.result ?? defaultRule, resources.result ?? []),
        lastScan: last.result ?? 0,
        checkpoints: checkpoints.result ?? {}
      })
  })
}

function commit(db: IDBDatabase, change: Change): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['listings', 'people', 'settings', 'tasks'], 'readwrite')
    if (change.replace) {
      const row = change.replace
      for (const key of ['listings', 'people', 'settings', 'tasks']) tx.objectStore(key).clear()
      for (const [id, value] of row.people) tx.objectStore('people').put({ id, value })
      change = {
        listings: [...row.listings.values()],
        resources: row.resources,
        rule: row.rule,
        templates: row.templates,
        audiences: row.audiences ?? [],
        textTemplates: row.textTemplates ?? [],
        tasks: row.tasks,
        sendLimits: row.sendLimits,
        deliveries: row.deliveries,
        excludedRecipients: row.excludedRecipients,
        logs: row.logs
      }
    }
    for (const k of [
      'logs',
      'templates',
      'backupDays',
      'backupAt',
      'audiences',
      'textTemplates',
      'sendLimits',
      'deliveries',
      'excludedRecipients'
    ] as const)
      if (change[k] !== undefined) tx.objectStore('settings').put(change[k], k)
    for (const task of change.tasks || []) {
      // Completed tasks have no index entry, so a later campaign can reuse the same copy.
      tx.objectStore('tasks').put({
        ...task,
        pendingGroup: task.state === 'sent' ? undefined : task.groupId
      })
    }
    for (const id of change.removeTasks ?? []) tx.objectStore('tasks').delete(id)
    if (change.removeTask) tx.objectStore('tasks').delete(change.removeTask)
    for (const item of change.listings || []) tx.objectStore('listings').put(item)
    if (change.follow) tx.objectStore('people').put(change.follow)
    if (change.resources) tx.objectStore('settings').put(change.resources, 'resources')
    if (change.rule) tx.objectStore('settings').put(change.rule, 'rule')
    if (change.checkpoints) tx.objectStore('settings').put(change.checkpoints, 'monitorCheckpoints')
    if (change.lastScan !== undefined) tx.objectStore('settings').put(change.lastScan, 'lastScan')
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => resolve()
  })
}

function apply(book: Book, change: Change): Book {
  if (change.replace) return change.replace
  const next = {
    ...book,
    sendLimits: change.sendLimits ?? book.sendLimits,
    deliveries: change.deliveries ?? book.deliveries,
    excludedRecipients: change.excludedRecipients ?? book.excludedRecipients,
    logs: change.logs ?? book.logs,
    templates: change.templates ?? book.templates,
    audiences: change.audiences ?? book.audiences,
    textTemplates: change.textTemplates ?? book.textTemplates,
    backupDays: change.backupDays ?? book.backupDays,
    backupAt: change.backupAt ?? book.backupAt,
    resources: change.resources ?? book.resources,
    rule: change.rule ?? book.rule,
    lastScan: change.lastScan ?? book.lastScan,
    checkpoints: change.checkpoints ?? book.checkpoints
  }
  if (change.listings?.length) {
    next.history = updateHistory(book.history, book.listings, change.listings)
    next.listings = new Map(book.listings)
    for (const row of change.listings || []) next.listings.set(row.id, row)
  }
  if (change.follow) next.people = new Map(book.people).set(change.follow.id, change.follow.value)
  if (change.tasks || change.removeTask || change.removeTasks) {
    const removed = new Set(change.removeTasks)
    const updates = new Map(change.tasks?.map((task) => [task.id, task]))
    next.tasks = [
      ...updates.values(),
      ...book.tasks.filter(
        (task) => !removed.has(task.id) && task.id !== change.removeTask && !updates.has(task.id)
      )
    ].sort((a, b) => b.createdAt - a.createdAt)
  }
  return next
}

interface ChannelBookController {
  currentBook: () => Book | null
  book: Book | null
  save: (change: Change) => Promise<boolean>
  error: string
  retry: () => void
  scan: (hours?: number, reviewBefore?: number, subset?: string[]) => Promise<void>
  stop: () => void
  status: string
  busy: boolean
  scanProgress: { current: number; total: number }
}

export function useChannelBook(
  account: string,
  connected: boolean,
  groups: Contact[],
  owner: string
): ChannelBookController {
  const { toast } = useToast()
  const [book, setBook] = useState<Book | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [scanProgress, advance] = useState({ current: 0, total: 1 })
  const [attempt, retry] = useState(0)
  const db = useRef<IDBDatabase | null>(null)
  const run = useRef<AbortController | null>(null)
  const savingRule = useRef(false)
  const latest = useRef(book)
  useEffect(() => {
    let disposed = false
    void openBook(account, () => {
      if (!disposed) setStatus('请关闭其他 TraceMemo 窗口，渠道数据将自动完成升级。')
    })
      .then(async (connection) => {
        if (disposed) {
          connection.close()
          return
        }
        db.current = connection
        const loaded = await readBook(connection)
        if (!disposed) {
          latest.current = loaded
          setBook(loaded)
          setStatus('')
          setError('')
        }
      })
      .catch(() => {
        if (!disposed) setError('渠道数据库无法打开，请检查本地存储后重试。')
      })
    return () => {
      disposed = true
      run.current?.abort()
      db.current?.close()
      db.current = null
    }
  }, [account, attempt])

  const save = useCallback(async (change: Change): Promise<boolean> => {
    const connection = db.current
    if (!connection) {
      setError('渠道数据库未连接，请重新打开渠道后重试。')
      return false
    }
    if (change.replace) {
      if (savingRule.current || run.current || latest.current?.rule.auto) return false
      setStatus('')
      savingRule.current = true
    }
    if (change.rule) {
      if (savingRule.current) return false
      savingRule.current = true
      const checkpoints = latest.current?.checkpoints ?? {}
      const keep = change.rule.continuous ? change.rule.groups : []
      change = {
        ...change,
        checkpoints: Object.fromEntries(
          keep.filter((id) => checkpoints[id]).map((id) => [id, checkpoints[id]])
        )
      }
      // A pending IPC read cannot be cancelled. Detach its scan so a new
      // rule can run immediately and the old response cannot publish results.
      run.current?.abort()
      run.current = null
      setBusy(false)
      setStatus('')
    }
    try {
      const current = latest.current
      if (change.replace && current) {
        // Restoring a channel backup must not reset local sending limits and usage.
        change = {
          ...change,
          replace: {
            ...change.replace,
            sendLimits: current.sendLimits,
            excludedRecipients: current.excludedRecipients,
            deliveries: current.deliveries
          }
        }
      } else if (change.tasks && current && !change.deliveries) {
        const deliveries = recordDeliveries(current.deliveries ?? [], change.tasks)
        if (deliveries !== current.deliveries) change = { ...change, deliveries }
      }
      await commit(connection, change)
      if (db.current !== connection || !latest.current) return false
      latest.current = apply(latest.current, change)
      setBook(latest.current)
      setError('')
      return true
    } catch (reason) {
      setError(
        reason instanceof DOMException && reason.name === 'ConstraintError'
          ? '已有相同的推广任务，请刷新后查看。'
          : '本地写入失败，请检查磁盘空间后重试。'
      )
      return false
    } finally {
      if (change.rule || change.replace) savingRule.current = false
    }
  }, [])

  const scan = useCallback(
    async (hours?: number, reviewBefore?: number, subset?: string[], checkRecent = false) => {
      const current = latest.current
      if (
        !connected ||
        !current ||
        savingRule.current ||
        run.current ||
        !current.rule.groups.length ||
        !groups.length
      )
        return
      const controller = new AbortController()
      const signal = controller.signal
      run.current = controller
      setBusy(true)
      const end = Math.floor(Date.now() / 1000)
      const checkpoints = { ...current.checkpoints }
      const targets = new Map(groups.map((group) => [group.md5, group]))
      let added = 0
      let updated = 0
      let failed = 0
      const rule = current.rule
      const ids = subset ? rule.groups.filter((id) => subset.includes(id)) : rule.groups
      const log: ScanLog = {
        at: end,
        kind: subset ? '按群检查' : hours ? '历史补采' : reviewBefore ? '定时回查' : '增量采集',
        count: 0,
        added: 0,
        updated: 0,
        groups: []
      }
      const compare = makeComparator(current.resources)
      const bargains = new Set<string>()
      const totals = (): string => '新增 ' + added + ' 条消息 · 更新 ' + updated + ' 条消息'
      try {
        const collect = buildCollector(rule, current.resources, undefined, (id) =>
          latest.current?.listings.get(id)
        )
        for (const [index, id] of ids.entries()) {
          if (signal.aborted) break
          advance({ current: index, total: ids.length })
          const group = targets.get(id)
          const counts = emptyCounts()
          const record: ScanLog['groups'][number] = {
            counts,
            latest: 0,
            hits: 0,
            id,
            name: group ? displayContactName(group) : '已不可用的群聊',
            count: 0,
            added: 0,
            updated: 0
          }
          log.groups.push(record)
          if (!group) {
            record.error = '未找到群聊，请重新选群'
            failed++
            continue
          }
          setStatus('正在采集 ' + (index + 1) + ' / ' + ids.length + ' 群 · ' + totals())
          try {
            // Split saturated time windows rather than dropping messages at a page boundary.
            const checkpoint = rule.continuous ? checkpoints[id] || 0 : current.lastScan
            const windows = scanWindows(rule, end, checkpoint, hours, reviewBefore, checkRecent)
            while (windows.length && !signal.aborted) {
              const [from, to] = windows.pop()!
              const messages = await window.api.getMessages(id, from, to, {
                limit: from === to ? undefined : 500,
                channelAccountRoot: account
              })
              if (signal.aborted) break
              if (messages.length >= 500 && to > from) {
                const mid = Math.floor((from + to) / 2)
                windows.push([from, mid], [mid + 1, to])
                continue
              }
              log.count += messages.length
              record.count += messages.length
              for (const m of messages)
                record.latest = Math.max(record.latest || 0, m.createTime || 0)
              const fresh = new Map<string, Listing>()
              const page =
                messages.length >= 100
                  ? await parseLargePage(
                      rule,
                      current.resources,
                      group,
                      messages,
                      latest.current!.listings,
                      signal
                    ).catch(() => null)
                  : null
              if (signal.aborted) break
              if (page) {
                counts.filtered += page.counts.filtered
                counts.skipped += page.counts.skipped
                counts.nonText += page.counts.nonText
                counts.noPrice += page.counts.noPrice
              }
              const rows = page?.rows ?? collect(group, messages, counts)
              for (const row of rows) {
                record.hits = (record.hits || 0) + row.offers.length
                const merged = mergeScan(
                  fresh.get(row.id) ?? latest.current?.listings.get(row.id),
                  row
                )
                if (merged) fresh.set(row.id, merged)
              }
              if (fresh.size) {
                let existing = 0
                for (const key of fresh.keys()) if (latest.current?.listings.has(key)) existing++
                if (rule.alerts) {
                  for (const row of fresh.values())
                    for (const [i, o] of row.offers.entries()) {
                      const old = latest.current?.listings.get(row.id)?.offers[i]
                      if (
                        (compare(o).gap ?? 0) > 0 &&
                        eligible(
                          { ...o, id: row.id, index: i, source: row, supplier: '' },
                          rule.validityDays
                        ) &&
                        old?.discount !== o.discount
                      )
                        bargains.add(row.id + ':' + i)
                    }
                }
                if (!(await save({ listings: [...fresh.values()] }))) {
                  if (run.current === controller) setStatus('采集中断 · ' + totals())
                  return
                }
                record.added += fresh.size - existing
                record.updated += existing
                added += fresh.size - existing
                updated += existing
              }
            }
            if (!signal.aborted && rule.continuous) checkpoints[id] = end
          } catch {
            record.error = '读取失败，请检查连接后重试'
            failed++
          }
        }
        if (!signal.aborted) {
          log.added = added
          log.updated = updated
          const logs = [log, ...(latest.current?.logs ?? [])].slice(0, 100)
          if (bargains.size) {
            const n = [...latest.current!.history.values()].filter(([q]) =>
              bargains.has(q.id)
            ).length
            if (n) toast({ title: '本轮发现 ' + n + ' 条低价线索，请到渠道核价' })
          }
          const saved = await save({
            logs,
            lastScan: failed || subset ? undefined : end,
            checkpoints: rule.continuous ? checkpoints : undefined
          })
          if (!saved) {
            if (run.current === controller) setStatus('进度保存失败 · ' + totals())
            return
          }
        }
        if (run.current !== controller) return
        setStatus(
          (signal.aborted
            ? '已停止'
            : failed === ids.length
              ? '采集失败'
              : failed
                ? '部分成功'
                : '采集完成') +
            ' · ' +
            totals() +
            (failed ? ' · ' + failed + ' 个群读取失败，请检查连接或重新选群' : '')
        )
      } catch {
        if (run.current === controller) setStatus('采集失败，请检查模型名称和采集规则')
      } finally {
        if (run.current === controller) {
          run.current = null
          setBusy(false)
        }
      }
    },
    [account, connected, groups, save, toast]
  )

  const auto = book?.rule.auto
  const monitor = book?.rule.continuous ? book.rule : undefined
  const catalog = useMemo(
    () => (monitor ? scanSignature(book?.resources || []) : ''),
    [monitor, book?.resources]
  )
  const backupDays = book?.backupDays
  const backupAt = book?.backupAt
  useEffect(() => {
    if (!connected || !backupDays || !owner) return
    let pending = false
    let disposed = false
    const backup = async (): Promise<void> => {
      const snapshot = latest.current
      if (
        !snapshot ||
        disposed ||
        pending ||
        Date.now() - snapshot.backupAt < backupDays * 86400000
      )
        return
      pending = true
      try {
        if (!(await window.api.channelBackup(owner, exportBook(snapshot, owner)))) throw new Error()
        if (!disposed) await save({ backupAt: Date.now() })
      } catch {
        if (!disposed) setError('渠道自动备份失败，请检查本地空间或手动备份')
      } finally {
        pending = false
      }
    }
    void backup()
    const timer = window.setInterval(() => void backup(), 3600000)
    return () => {
      disposed = true
      window.clearInterval(timer)
    }
  }, [backupDays, backupAt, owner, save, connected])
  const hasGroups = groups.length > 0
  const scanRef = useRef(scan)
  useEffect(() => {
    scanRef.current = scan
  }, [scan])
  useEffect(() => {
    if (!connected) {
      if (run.current) {
        run.current.abort()
        run.current = null
        setBusy(false)
        setStatus('连接已断开，本次采集已中止')
      }
      return
    }
    if (!auto || !hasGroups) return
    const changedGroups = new Set<string>()
    let pendingAll = false
    let checkRecent = false
    let pending = false
    let full = !!monitor
    let review = false
    let cursor = 0
    const refresh = (): void => {
      if (run.current || savingRule.current) {
        pending = true
        return
      }
      const hours = monitor && full ? scanRange(monitor).hours : undefined
      let before: number | undefined
      if (monitor && review && !full) {
        const now = Math.floor(Date.now() / 1000)
        if (cursor <= now - scanRange(monitor).hours * 3600) cursor = now
        before = cursor
        cursor -= reviewSize(monitor)
      }
      const subset =
        monitor && !review && !full && !pendingAll && changedGroups.size
          ? [...changedGroups]
          : undefined
      changedGroups.clear()
      pendingAll = false
      pending = false
      full = false
      review = false
      void scanRef.current(hours, before, subset, checkRecent)
      checkRecent = false
    }
    const unsubscribe = window.api.onWcdbChange(({ json }) => {
      if (!isRelevantMessageMonitorEvent(json, monitor?.groups)) return
      pending = true
      const match = monitor?.groups.filter(
        (g) => g.length >= 8 && json.toLowerCase().includes(g.toLowerCase())
      )
      if (match?.length) match.forEach((id) => changedGroups.add(id))
      else pendingAll = true
    })
    refresh()
    const interval = monitor ? 2000 : 10000
    let last = Date.now(),
      lastReview = last
    const tick = (): void => {
      const now = Date.now()
      if (now - last >= 60000) {
        checkRecent = true
        pendingAll = true
        last = now
        if (monitor && now - lastReview >= (monitor.reviewMinutes || 1) * 60000) {
          review = true
          lastReview = now
        }
        refresh()
      } else if (pending) refresh()
    }
    let fallback: number | undefined
    let disposed = false
    const unbind = window.api.onChannelPulse(tick)
    void window.api
      .channelClock(interval)
      .catch(() => false)
      .then((ok) => {
        if (!ok && !disposed) fallback = window.setInterval(tick, interval)
      })
    return () => {
      disposed = true
      unsubscribe()
      unbind()
      void window.api.channelClock(0).catch(() => false)
      window.clearInterval(fallback)
    }
  }, [auto, connected, hasGroups, monitor, catalog])
  return {
    book,
    currentBook: () => latest.current,
    save,
    error,
    retry: () => retry((n) => n + 1),
    scan,
    stop: () => run.current?.abort(),
    status,
    busy,
    scanProgress
  }
}
