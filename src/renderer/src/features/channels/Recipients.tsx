import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { Contact } from '../../../../shared/types'
import { promotionName } from '../../../../shared/channel-promotion'
import {
  Button,
  Input,
  ScrollArea,
  Checkbox,
  SegmentedControl,
  SegmentedControlItem
} from '../../components/ui'
import { Search, Users, UserRound, Plus, Trash2, Send, X } from '../../components/ui/icons'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { matchContacts, audienceSummary, type Audience } from './promotions'

export function Roster<T>({
  items,
  row,
  id,
  label,
  reset = '',
  height = 52
}: {
  items: T[]
  row: (item: T) => ReactNode
  id: (item: T) => string
  label: string
  reset?: string
  height?: number
}): ReactElement {
  const viewport = useRef<HTMLDivElement>(null)
  // This viewport reads its scroll position directly from the virtualizer.
  // eslint-disable-next-line react-hooks/incompatible-library
  const list = useVirtualizer({
    count: items.length,
    getScrollElement: () => viewport.current,
    estimateSize: () => height,
    overscan: 5
  })
  useLayoutEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0
  }, [reset])
  return (
    <ScrollArea
      className="pr-roster"
      viewportProps={{ ref: viewport, tabIndex: 0, 'aria-label': label, role: 'region' }}
    >
      {items.length === 0 ? (
        <p className="pr-empty">暂无匹配项</p>
      ) : (
        <div style={{ height: list.getTotalSize(), position: 'relative' }}>
          {list.getVirtualItems().map((v) => (
            <div
              className="pr-row"
              key={id(items[v.index])}
              style={{ height: v.size, transform: 'translateY(' + v.start + 'px)' }}
            >
              {row(items[v.index])}
            </div>
          ))}
        </div>
      )}
    </ScrollArea>
  )
}

export function Person({
  name,
  user,
  detail
}: {
  name: string
  user: boolean
  detail: string
}): ReactElement {
  return (
    <>
      <span className={'pr-icon ' + (user ? '' : 'group')}>
        {user ? <UserRound size={17} /> : <Users size={17} />}
      </span>
      <span className="pr-label" title={name + ' · ' + detail}>
        <b>{name}</b>
        <small>
          {user ? '联系人' : '群聊'} · {detail}
        </small>
      </span>
    </>
  )
}
export function SearchBox({
  name,
  value,
  set
}: {
  name: string
  value: string
  set: (s: string) => void
}): ReactElement {
  return (
    <div className="pr-search">
      <Search size={16} />
      <Input
        type="search"
        aria-label={name}
        placeholder={name}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  )
}
export function Switcher({
  name,
  items,
  value,
  set
}: {
  name: string
  items: string[]
  value: string
  set: (s: string) => void
}): ReactElement {
  return (
    <SegmentedControl aria-label={name} value={value} onValueChange={set}>
      {items.map((t) => (
        <SegmentedControlItem key={t} value={t}>
          {t}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
export function Recipients({
  people,
  ids,
  change,
  review = false,
  label = '发送名单',
  initial = '全部'
}: {
  people: Contact[]
  ids?: Set<string>
  change?: (values: string[], add: boolean) => void
  review?: boolean
  label?: string
  initial?: string
}): ReactElement {
  const [search, set] = useState('')
  const [filter, pick] = useState(initial)
  const rows = useMemo(
    () =>
      matchContacts(people, search).filter(
        (c) =>
          filter === '全部' ||
          (filter === '已选'
            ? ids?.has(c.md5)
            : filter === '群聊'
              ? c.type === 'group'
              : c.type === 'user')
      ),
    [people, ids, filter, search]
  )
  const full = rows.length > 0 && rows.every((c) => ids?.has(c.md5))
  return (
    <div className="pr-picker">
      <SearchBox name="搜索联系人、备注、群名或微信号" value={search} set={set} />
      <div className="pr-line wrap">
        <Switcher
          name={label + '筛选'}
          items={review ? ['全部', '联系人', '群聊'] : ['全部', '联系人', '群聊', '已选']}
          value={filter}
          set={pick}
        />
        <small className="ml-auto">{rows.length} 项</small>
        {!review && (
          <Button
            variant="ghost"
            size="sm"
            disabled={!rows.length}
            onClick={() =>
              change?.(
                rows.map((c) => c.md5),
                !full
              )
            }
          >
            {full ? '取消当前' : '全选结果'}
          </Button>
        )}
      </div>
      <Roster
        items={rows}
        label={label}
        id={(c) => c.md5}
        reset={search + filter}
        row={(c) => {
          const selected = !!ids?.has(c.md5)
          const name = promotionName(c)
          const person = <Person name={name} user={c.type === 'user'} detail={c.m_nsUsrName} />
          return review ? (
            <div className="pr-person">{person}</div>
          ) : (
            <label className={'pr-person ' + (selected ? 'picked' : '')}>
              <Checkbox
                aria-label={name}
                checked={selected}
                onCheckedChange={() => change?.([c.md5], !selected)}
              />
              {person}
            </label>
          )
        }}
      />
    </div>
  )
}
export function AudienceManager({
  groups,
  people,
  save,
  applyGroup,
  connected
}: {
  groups: Audience[]
  people: Contact[]
  save: (groups: Audience[]) => Promise<boolean>
  applyGroup: (g: Audience) => void
  connected: boolean
}): ReactElement {
  const blank = { id: '', name: '', ids: [] }
  const [draft, set] = useState<Audience>(groups[0] ?? blank)
  const [query, search] = useState('')
  const [memberQuery, filterMembers] = useState('')
  const [busy, lock] = useState(false)
  const ask = useConfirmation()
  const selected = useMemo(() => new Set(draft.ids), [draft.ids])
  const members = useMemo(() => people.filter((c) => selected.has(c.md5)), [selected, people])
  const index = useMemo(() => new Map(people.map((c) => [c.md5, c])), [people])
  const lookup = (g: Audience): Contact[] =>
    g.ids.map((id) => index.get(id)).filter((c): c is Contact => !!c)
  const missing = selected.size - members.length
  const change = (values: string[], add: boolean): void => {
    const next = new Set(draft.ids)
    for (const id of values) {
      if (add) next.add(id)
      else next.delete(id)
    }
    set({ ...draft, ids: [...next] })
  }
  const name = draft.name.trim()
  const conflict = groups.some(
    (g) => g.id !== draft.id && g.name.toLowerCase() === name.toLowerCase()
  )
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(groups.find((g) => g.id === draft.id) ?? blank)
  const open = async (g: Audience): Promise<void> => {
    if (
      dirty &&
      !(await ask({
        title: '放弃当前分组的修改？',
        description: '已保存的成员不会改变。',
        action: '放弃修改'
      }))
    )
      return
    filterMembers('')
    set(g)
  }
  const commit = async (remove = false, go = false): Promise<void> => {
    if (busy) return
    lock(true)
    try {
      if (
        remove &&
        !(await ask({
          title: '删除「' + draft.name + '」？',
          description: '仅删除本地分组，保留好友、群聊和历史推广任务。',
          action: '删除分组',
          destructive: true
        }))
      )
        return
      const g = { ...draft, id: draft.id || crypto.randomUUID(), name }
      const next = remove
        ? groups.filter((v) => v.id !== draft.id)
        : !draft.id
          ? [g, ...groups]
          : groups.map((v) => (v.id === draft.id ? g : v))
      if ((dirty || remove) && !(await save(next))) return
      if (remove) filterMembers('')
      set(remove ? (next[0] ?? blank) : g)
      search('')
      if (go) applyGroup(g)
    } finally {
      lock(false)
    }
  }
  const invalid = busy || conflict || !name || !draft.ids.length
  return (
    <div className="pr-manage" inert={busy}>
      <aside className="pr-pane">
        <div className="pr-line">
          <h2>我的分组</h2>
          <small>{groups.length}</small>
        </div>
        <Button variant="outline" onClick={() => void open(blank)}>
          <Plus size={15} />
          新建分组
        </Button>
        <SearchBox name="搜索分组" value={query} set={search} />
        <ScrollArea className="pr-roster">
          {groups
            .filter((g) => g.name.toLowerCase().includes(query.toLowerCase()))
            .map((g) => (
              <button
                key={g.id}
                className={'pr-folder ' + (draft.id === g.id ? 'picked' : '')}
                onClick={() => void open(g)}
              >
                <b title={g.name}>{g.name}</b>
                <small>{audienceSummary(lookup(g))}</small>
              </button>
            ))}
          {!groups.length && <p className="pr-empty">填写名称并勾选成员，保存第一个分组。</p>}
        </ScrollArea>
        <small>本地分组不影响微信通讯录。</small>
      </aside>
      <section className="pr-pane">
        <div className="pr-line">
          <b>分组名称</b>
          <Input
            aria-label="分组名称"
            placeholder="如 视频模型客户"
            value={draft.name}
            maxLength={48}
            onChange={(e) => set({ ...draft, name: e.target.value })}
          />
          {draft.id && (
            <Button size="sm" variant="ghost" onClick={() => void commit(true)}>
              <Trash2 size={15} />
              删除
            </Button>
          )}
        </div>
        {conflict && <small role="alert">已有同名分组，请换一个名称</small>}
        <div className="pr-duo">
          <div className="pr-stack">
            <h2>微信通讯录</h2>
            <Recipients
              key={draft.id}
              people={people}
              ids={selected}
              change={change}
              label="微信通讯录"
            />
          </div>
          <div className="pr-stack pr-member">
            <div className="pr-line">
              <h2>组内成员 · {selected.size}</h2>
              {!!selected.size && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  onClick={() => set({ ...draft, ids: [] })}
                >
                  清空
                </Button>
              )}
            </div>
            <small>{audienceSummary(members)}</small>
            <SearchBox name="搜索组内成员" value={memberQuery} set={filterMembers} />
            {!!missing && <small role="alert">{missing} 个会话暂不可用，保存时保留</small>}
            <Roster
              label="组内成员"
              items={
                memberQuery.trim()
                  ? matchContacts(members, memberQuery).map((c) => c.md5)
                  : draft.ids
              }
              reset={draft.id + memberQuery}
              id={(id) => id}
              row={(id) => {
                const c = index.get(id)
                return (
                  <div className="pr-person">
                    {c ? (
                      <Person
                        name={promotionName(c)}
                        user={c.type === 'user'}
                        detail={c.m_nsUsrName}
                      />
                    ) : (
                      <span className="pr-label">
                        <b>暂不可用</b>
                        <small>{id}</small>
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={'移出 ' + (c ? promotionName(c) : id)}
                      onClick={() => change([id], false)}
                    >
                      <X size={15} />
                    </Button>
                  </div>
                )
              }}
            />
          </div>
        </div>
        <div className="pr-line wrap">
          <small>
            {dirty ? '修改尚未保存' : draft.id ? '分组已保存' : '可同时勾选联系人和群聊'}
          </small>
          <Button
            className="ml-auto"
            variant="outline"
            disabled={invalid || !dirty}
            onClick={() => void commit()}
          >
            保存分组
          </Button>
          <Button
            disabled={invalid || !members.length || !connected}
            onClick={() => void commit(false, true)}
          >
            <Send size={15} />
            {dirty ? '保存并推广' : '用此分组推广'}
          </Button>
        </div>
      </section>
    </div>
  )
}
