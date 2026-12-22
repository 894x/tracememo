import { useState, type ReactElement } from 'react'
import { Button, Input, SegmentedControl, SegmentedControlItem } from '../../components/ui'
import { ArrowLeft, Check, Copy, Messages, Search, Send, Trash2 } from '../../components/ui/icons'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { focusWechat, taskLabels, type PromotionTask } from './promotions'
import type { Change } from './useChannelBook'

function timestamp(time: number): string {
  return new Date(time).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

export function PromotionQueue({
  issue,
  tasks,
  connected,
  progress,
  publish,
  stop,
  initialId,
  save,
  error,
  back
}: {
  issue: (task: PromotionTask) => string
  tasks: PromotionTask[]
  connected: boolean
  progress: string
  publish: (tasks: PromotionTask[]) => Promise<void>
  stop: () => void
  initialId: string
  save: (change: Change) => Promise<boolean>
  error: string
  back: () => void
}): ReactElement {
  const [selection, select] = useState(initialId)
  const [filter, setFilter] = useState('pending')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(100)
  const [editing, setBusy] = useState(false)
  const busy = editing || Boolean(progress)
  const [notice, setNotice] = useState('')
  const confirm = useConfirmation()
  const pending = tasks.filter((task) => task.state !== 'sent')
  const history = tasks
    .filter((task) => task.state === 'sent')
    .sort((a, b) => b.updatedAt - a.updatedAt)
  const query = search.trim().toLowerCase()
  const rows = (filter === 'pending' ? pending : history).filter((task) =>
    [task.groupName, task.username, task.content].some((value) =>
      value.toLowerCase().includes(query)
    )
  )
  const selected =
    rows.find((task) => task.state === 'sending') ??
    rows.find((task) => task.id === selection) ??
    rows[0]
  const publishOne = async (task: PromotionTask): Promise<void> => {
    if (busy || !connected || issue(task)) return
    if (
      (task.state === 'uncertain' || task.state === 'copied' || task.state === 'sending') &&
      !(await confirm({
        title: '确认发送至「' + task.groupName + '」？',
        description: '请先核对微信记录，确认此文案尚未发送，避免重复推广。',
        action: '确认自动发送'
      }))
    )
      return
    setNotice('')
    await publish([task])
  }

  const copy = async (task: PromotionTask, groupOnly: boolean): Promise<void> => {
    if (busy || (!groupOnly && issue(task))) return
    setBusy(true)
    setNotice('')
    try {
      const result = await window.api.copyText(groupOnly ? task.groupName : task.content)
      if (!result.success) throw new Error('复制失败')
      if (groupOnly) {
        setNotice('已复制会话名称，请在微信中搜索。发送前请重新复制文案。')
        return
      }
      if (
        !(await save({
          tasks: [{ ...task, updatedAt: Date.now(), state: 'copied', error: undefined }]
        }))
      ) {
        setNotice('文案已复制，任务状态保存失败。')
        return
      }
      const focused = await focusWechat()
      setNotice(
        focused
          ? '已复制文案。发送后请标记已发送。'
          : '文案已复制，请手动切换到微信，核对会话后粘贴发送。'
      )
    } catch {
      const message = groupOnly
        ? '会话名称复制失败，请手动搜索。'
        : '文案复制失败，请重试或手动复制。'
      setNotice(message)
      if (!groupOnly && (task.state === 'queued' || task.state === 'failed')) {
        await save({ tasks: [{ ...task, state: 'failed', updatedAt: Date.now(), error: message }] })
      }
    } finally {
      setBusy(false)
    }
  }

  const finish = async (task: PromotionTask, remove: boolean): Promise<void> => {
    if (busy) return
    const approved = await confirm(
      remove
        ? {
            title: '删除这条推广记录？',
            description: '将移除「' + task.groupName + '」的本地任务和文案。',
            action: '删除',
            destructive: true
          }
        : {
            title: '已在微信中发送给「' + task.groupName + '」？',
            description: '确认后，这条任务会转入已发送记录。此操作仅更新本地状态。',
            action: '确认已发送'
          }
    )
    if (!approved) return
    setBusy(true)
    const ok = await save(
      remove
        ? { removeTask: task.id }
        : {
            tasks: [
              { ...task, state: 'sent', automatic: false, updatedAt: Date.now(), error: undefined }
            ]
          }
    )
    setBusy(false)
    if (ok) {
      select('')
      setNotice('')
    }
  }

  return (
    <div className="channel-hub promotion-hub">
      <section className="channel-main">
        <div className="channel-top">
          <Button variant="ghost" size="sm" disabled={busy} onClick={back}>
            <ArrowLeft size={16} />
            模型渠道
          </Button>
          <h1>推广任务</h1>
          {progress && (
            <>
              <span role="status" className="channel-note truncate">
                {progress}
              </span>
              <Button size="sm" variant="outline" onClick={stop}>
                {progress.startsWith('正在发送') ? '发完当前会话后停止' : '立即暂停'}
              </Button>
            </>
          )}
        </div>
        <div className="channel-tools">
          <SegmentedControl
            aria-label="推广任务状态"
            value={filter}
            disabled={busy}
            onValueChange={(value) => {
              setFilter(value)
              setLimit(100)
              select('')
              setNotice('')
            }}
          >
            <SegmentedControlItem value="pending">待办 {pending.length}</SegmentedControlItem>
            <SegmentedControlItem value="history">已发送 {history.length}</SegmentedControlItem>
          </SegmentedControl>
          <div className="relative flex-1 min-w-40">
            <Search size={16} className="absolute left-3 top-2" />
            <Input
              aria-label="搜索推广任务"
              placeholder="搜索好友、群名或文案"
              type="search"
              className="pl-9"
              disabled={busy}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setNotice('')
                select('')
                setLimit(100)
              }}
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <div className="channel-list" key={filter + search}>
          <div className="channel-header promotion-columns">
            <span>发送对象 / 文案</span>
            <span>状态</span>
            <span>{filter === 'pending' ? '创建时间' : '确认时间'}</span>
          </div>
          {rows.slice(0, limit).map((task) => (
            <div
              key={task.id}
              className={'channel-entry ' + (selected === task ? 'is-selected' : '')}
            >
              <Button
                variant="ghost"
                disabled={busy}
                aria-pressed={selected === task}
                className="promotion-columns"
                onClick={() => {
                  select(task.id)
                  setNotice('')
                }}
              >
                <span className="channel-name">
                  <i>
                    <Messages size={16} />
                  </i>
                  <b className="truncate">
                    {task.groupName}
                    <small className="truncate">{task.content}</small>
                  </b>
                </span>
                <span>
                  <em data-state={task.state}>{taskLabels[task.state]}</em>
                </span>
                <time>{timestamp(task.state === 'sent' ? task.updatedAt : task.createdAt)}</time>
              </Button>
            </div>
          ))}
          {rows.length > limit && (
            <Button variant="ghost" className="w-full" onClick={() => setLimit((n) => n + 100)}>
              显示更多
            </Button>
          )}
          {!rows.length && (
            <div className="channel-empty">
              <Messages size={32} />
              {query
                ? '没有匹配的推广任务'
                : filter === 'pending'
                  ? '暂无待办，返回模型渠道生成推广。'
                  : '还没有手动确认的发送记录'}
            </div>
          )}
        </div>
      </section>
      <aside className="channel-detail" key={selected?.id}>
        {selected ? (
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2>{selected.recipientType === 'user' ? '联系人' : '目标群'}</h2>
              <em data-state={selected.state}>{taskLabels[selected.state]}</em>
            </div>
            <div className="channel-name">
              <b className="select-text">
                {selected.groupName}
                <small>{selected.username}</small>
              </b>
              {selected.state !== 'sent' && (
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-auto shrink-0"
                  disabled={busy}
                  onClick={() => void copy(selected, true)}
                >
                  {selected.recipientType === 'user' ? '复制联系人名称' : '复制群名'}
                </Button>
              )}
            </div>
            <div className="channel-source">
              <p>{selected.content}</p>
            </div>
            {selected.state === 'sent' ? (
              <small>
                {selected.automatic
                  ? selected.mode === 'external'
                    ? '接口发送成功'
                    : selected.recipientType === 'user'
                      ? '已匹配本会话发出记录'
                      : '已匹配本群发出记录'
                  : '手动确认'}{' '}
                · {timestamp(selected.updatedAt)}
              </small>
            ) : (
              <>
                <p className="channel-note">
                  {connected
                    ? '自动发送时请保持微信主窗口可见，期间请勿操作键鼠。'
                    : '请先连接当前微信账号。'}
                </p>
                {(notice || selected.error) && (
                  <p role="status" className="channel-note">
                    {notice || selected.error}
                  </p>
                )}
                {issue(selected) && (
                  <p role="alert" className="channel-warning">
                    {issue(selected)}
                  </p>
                )}
                <Button
                  disabled={busy || !connected || !!issue(selected)}
                  onClick={() => void publishOne(selected)}
                >
                  <Send size={16} />
                  {progress
                    ? '正在发布…'
                    : selected.mode === 'external'
                      ? '通过外部接口发送'
                      : selected.recipientType === 'user'
                        ? '自动发送给此好友'
                        : '自动发送到此群'}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy || !!issue(selected)}
                  onClick={() => void copy(selected, false)}
                >
                  <Copy size={16} />
                  {selected.state === 'copied' ? '重新复制并切换到微信' : '复制文案并切换到微信'}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void finish(selected, false)}
                >
                  <Check size={16} />
                  标记已发送
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              disabled={busy}
              onClick={() => void finish(selected, true)}
            >
              <Trash2 size={15} />
              删除记录
            </Button>
          </div>
        ) : (
          <div className="channel-empty">选择任务查看文案</div>
        )}
      </aside>
    </div>
  )
}
