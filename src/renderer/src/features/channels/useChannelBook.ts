import { useCallback, useEffect, useRef, useState } from 'react'
import type { Contact } from '../../../../shared/types'
import { isRelevantMessageMonitorEvent } from '../../utils/message-monitor'
import { collect, defaultRule, type Listing, type FollowUp, type Rule } from './quotes'
import type { PromotionTask } from './promotions'

interface Book {
  listings: Map<string, Listing>
  people: Map<string, FollowUp>
  tasks: PromotionTask[]
  rule: Rule
  lastScan: number
}
export type Change = {
  tasks?: PromotionTask[]
  removeTask?: string
  listings?: Listing[]
  follow?: { id: string; value: FollowUp }
  rule?: Rule
  lastScan?: number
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
    const tasks = tx.objectStore('tasks').getAll()
    const listings = tx.objectStore('listings').getAll()
    const people = tx.objectStore('people').getAll()
    const rule = tx.objectStore('settings').get('rule')
    const last = tx.objectStore('settings').get('lastScan')
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () =>
      resolve({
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
        rule: rule.result ?? defaultRule,
        lastScan: last.result ?? 0
      })
  })
}

function commit(db: IDBDatabase, change: Change): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['listings', 'people', 'settings', 'tasks'], 'readwrite')
    for (const task of change.tasks || []) {
      // Completed tasks have no index entry, so a later campaign can reuse the same copy.
      tx.objectStore('tasks').put({
        ...task,
        pendingGroup: task.state === 'sent' ? undefined : task.groupId
      })
    }
    if (change.removeTask) tx.objectStore('tasks').delete(change.removeTask)
    for (const item of change.listings || []) tx.objectStore('listings').put(item)
    if (change.follow) tx.objectStore('people').put(change.follow)
    if (change.rule) tx.objectStore('settings').put(change.rule, 'rule')
    if (change.lastScan !== undefined) tx.objectStore('settings').put(change.lastScan, 'lastScan')
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => resolve()
  })
}

function apply(book: Book, change: Change): Book {
  const next = {
    ...book,
    rule: change.rule ?? book.rule,
    lastScan: change.lastScan ?? book.lastScan
  }
  if (change.listings?.length) {
    next.listings = new Map(book.listings)
    for (const row of change.listings || []) next.listings.set(row.id, row)
  }
  if (change.follow) next.people = new Map(book.people).set(change.follow.id, change.follow.value)
  if (change.tasks || change.removeTask) {
    const updates = new Map(change.tasks?.map((task) => [task.id, task]))
    next.tasks = [
      ...updates.values(),
      ...book.tasks.filter((task) => task.id !== change.removeTask && !updates.has(task.id))
    ].sort((a, b) => b.createdAt - a.createdAt)
  }
  return next
}

interface ChannelBookController {
  book: Book | null
  save: (change: Change) => Promise<boolean>
  error: string
  retry: () => void
  scan: (hours?: number) => Promise<void>
  stop: () => void
  status: string
  busy: boolean
}

export function useChannelBook(
  account: string,
  connected: boolean,
  groups: Contact[]
): ChannelBookController {
  const [book, setBook] = useState<Book | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, retry] = useState(0)
  const db = useRef<IDBDatabase | null>(null)
  const run = useRef<AbortController | null>(null)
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
    if (!connection) return false
    try {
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
    }
  }, [])

  const scan = useCallback(
    async (hours?: number) => {
      const current = latest.current
      if (!connected || !current || run.current || !current.rule.groups.length || !groups.length)
        return
      const controller = new AbortController()
      const signal = controller.signal
      run.current = controller
      setBusy(true)
      const end = Math.floor(Date.now() / 1000)
      const start = hours ? end - hours * 3600 : (current.lastScan || end) - 90
      const targets = new Map(groups.map((group) => [group.md5, group]))
      let added = 0
      let failed = 0
      const rule = current.rule
      try {
        for (const [index, id] of rule.groups.entries()) {
          if (signal.aborted) break
          const group = targets.get(id)
          if (!group) {
            failed++
            continue
          }
          setStatus(
            '正在采集 ' +
              (index + 1) +
              ' / ' +
              rule.groups.length +
              ' 群 · 已新增 ' +
              added +
              ' 条消息'
          )
          try {
            // Split saturated time windows rather than dropping messages at a page boundary.
            const windows = [[start, end]]
            while (windows.length && !signal.aborted) {
              const [from, to] = windows.pop()!
              const messages = await window.api.getMessages(id, from, to, {
                limit: from === to ? undefined : 500,
                channelAccountRoot: account
              })
              if (signal.aborted) break
              if (messages.length >= 500 && to > from) {
                const mid = Math.floor((from + to) / 2)
                windows.push([mid + 1, to], [from, mid])
                continue
              }
              const fresh = new Map<string, Listing>()
              for (const row of collect(group, messages, rule)) {
                if (!latest.current?.listings.has(row.id)) fresh.set(row.id, row)
              }
              if (fresh.size) {
                if (!(await save({ listings: [...fresh.values()] }))) {
                  setStatus('采集中断，已新增 ' + added + ' 条消息')
                  return
                }
                added += fresh.size
              }
            }
          } catch {
            failed++
          }
        }
        if (!signal.aborted && !failed) await save({ lastScan: end })
        setStatus(
          (signal.aborted ? '已停止' : '采集完成') +
            ' · 新增 ' +
            added +
            ' 条消息' +
            (failed ? ' · ' + failed + ' 个群读取失败，请检查连接或重新选群' : '')
        )
      } finally {
        run.current = null
        setBusy(false)
      }
    },
    [account, connected, groups, save]
  )

  const auto = book?.rule.auto
  const hasGroups = groups.length > 0
  const scanRef = useRef(scan)
  useEffect(() => {
    scanRef.current = scan
  }, [scan])
  useEffect(() => {
    if (!connected) {
      run.current?.abort()
      return
    }
    if (!auto || !hasGroups) return
    let pending = false
    const refresh = (): void => {
      void scanRef.current()
    }
    const unsubscribe = window.api.onWcdbChange(({ json }) => {
      if (isRelevantMessageMonitorEvent(json)) pending = true
    })
    refresh()
    const events = window.setInterval(() => {
      if (pending && !run.current) {
        pending = false
        refresh()
      }
    }, 10000)
    const timer = window.setInterval(refresh, 60000)
    return () => {
      unsubscribe()
      window.clearInterval(events)
      window.clearInterval(timer)
    }
  }, [auto, connected, hasGroups])
  return {
    book,
    save,
    error,
    retry: () => retry((n) => n + 1),
    scan,
    stop: () => run.current?.abort(),
    status,
    busy
  }
}
