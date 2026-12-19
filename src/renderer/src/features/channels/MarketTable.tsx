import { useState, type ReactElement } from 'react'
import { Button, Checkbox, Popover, PopoverContent, PopoverTrigger } from '../../components/ui'
import { ModelIcon } from '../../components/ui/ModelIcon'
import { Choice } from './ChannelForms'
import { type Quote } from './quotes'
import { stateOf } from './pricing'
import type { Comparison } from './comparison'
import { defaultView, type ViewOptions } from './marketView'

const fields = [
  '模型 / 档位',
  '类型 / 地区',
  '我的成本',
  '群内报价',
  '价格差',
  '发布者 / 群',
  '核价',
  '时间'
]
const defaults = [141, 85, 75, 76, 74, 106, 75, 99]
export function ColumnPicker({
  view,
  set,
  quotes,
  comparing
}: {
  view: ViewOptions
  set: (v: ViewOptions) => void
  quotes: Quote[]
  comparing: boolean
}): ReactElement {
  const visible = view.columns.length ? view.columns : initial(comparing)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" aria-label="列和筛选">
          {view.type || view.group ? '筛选中' : '列和筛选'}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="grid gap-3 max-h-[68vh] overflow-auto text-sm">
        {(['type', 'group'] as const).map((k, i) => {
          const label = i ? '全部来源群' : '全部渠道'
          return (
            <Choice
              key={k}
              label={label}
              value={view[k] || label}
              items={[
                label,
                ...new Set(
                  [view[k], ...quotes.map((q) => (i ? q.source.group : q.channel))].filter(Boolean)
                )
              ]}
              onChange={(v) => set({ ...view, [k]: v === label ? '' : v })}
            />
          )
        })}
        <b>显示列 · 拖动表头边缘调整宽度</b>
        {fields.slice(1).map((field, i) => (
          <label key={field}>
            <Checkbox
              checked={visible.includes(i + 1)}
              onCheckedChange={(yes) =>
                set({
                  ...view,
                  columns: yes ? [...visible, i + 1] : visible.filter((n) => n !== i + 1)
                })
              }
            />{' '}
            {field}
          </label>
        ))}
        <Button variant="outline" onClick={() => set(defaultView)}>
          恢复默认
        </Button>
      </PopoverContent>
    </Popover>
  )
}
const initial = (comparing: boolean): number[] =>
  comparing ? [0, 1, 2, 3, 4, 5, 7] : [0, 1, 3, 5, 6, 7]
export function MarketTable({
  view,
  set,
  rows,
  compare,
  focused,
  comparing,
  days,
  checked,
  toggle,
  select,
  selected,
  when
}: {
  view: ViewOptions
  set: (v: ViewOptions) => void
  rows: Quote[]
  compare: (q: Quote) => Comparison
  focused: (model: string) => boolean
  comparing: boolean
  days?: number
  checked: string[]
  toggle: (id: string, value: boolean) => void
  select: (q: Quote) => void
  selected?: Quote
  when: (seconds: number) => string
}): ReactElement {
  const fieldsVisible = (view.columns.length ? view.columns : initial(comparing))
    .slice()
    .sort((a, b) => a - b)
  const width = (n: number): number => view.widths[n] || defaults[n]
  const [dragging, drag] = useState<{ idx: number; x: number; size: number }>()
  const cell = (q: Quote, i: number): ReactElement => {
    const result = compare(q)
    const state = stateOf(q, days)
    switch (i) {
      case 0:
        return (
          <span className="channel-name">
            <i>
              <ModelIcon model={q.model} vision={/kling|可灵/i.test(q.model)} />
            </i>
            <b>
              {q.model}
              {focused(q.model) && (
                <span aria-label="重点关注" title="重点关注" className="model-star">
                  {' '}
                  ★
                </span>
              )}
              <small>{q.tier}</small>
            </b>
          </span>
        )
      case 1:
        return <span>{q.channel || '类型待确认'}</span>
      case 2:
        return <span>{result.base?.discount || '—'}</span>
      case 3:
        return (
          <b>
            {q.discount}
            {!fieldsVisible.includes(6) && <small>{state}</small>}
          </b>
        )
      case 4:
        return (
          <span
            className={
              (result.gap ?? 0) > 0 ? 'verified' : (result.gap ?? 0) < 0 ? 'text-destructive' : ''
            }
          >
            {result.label}
            {result.saving !== undefined && <small>{(result.saving * 100).toFixed(1)}%</small>}
          </span>
        )
      case 5:
        return (
          <span>
            {q.source.sender || '待补充'}
            <small>{q.source.group || '手动录入'}</small>
          </span>
        )
      case 6:
        return <em className={state === '已核价' ? 'verified' : ''}>{state}</em>
      default:
        return <time>{when(q.source.time)}</time>
    }
  }
  const gridTemplateColumns = fieldsVisible
    .map((i) =>
      view.widths[i]
        ? width(i) + 'px'
        : 'minmax(' + width(i) + 'px, ' + (i === 0 ? '1.6' : '1') + 'fr)'
    )
    .join(' ')
  const minWidth = fieldsVisible.reduce((n, i) => n + width(i), 0) + 32
  return (
    <div className="channel-market" style={{ minWidth }}>
      <div className="market-head" style={{ gridTemplateColumns }}>
        {fieldsVisible.map((i) => (
          <div key={i}>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                set({
                  ...view,
                  sort: i,
                  reverse: view.sort === i ? !view.reverse : i === 7 || i === 4
                })
              }
            >
              {fields[i]} {view.sort === i ? (view.reverse ? '↓' : '↑') : ''}
            </Button>
            <span
              role="separator"
              aria-label={'调整' + fields[i] + '宽度'}
              aria-orientation="vertical"
              tabIndex={0}
              aria-valuenow={width(i)}
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
                event.preventDefault()
                const widths = [...view.widths]
                widths[i] = Math.min(
                  420,
                  Math.max(i === 0 ? 135 : 74, width(i) + (event.key === 'ArrowLeft' ? -10 : 10))
                )
                set({ ...view, widths })
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag({ idx: i, x: e.clientX, size: e.currentTarget.parentElement!.offsetWidth })
              }}
              onPointerMove={(e) => {
                if (dragging?.idx !== i) return
                const widths = [...view.widths]
                widths[i] = Math.min(
                  420,
                  Math.max(i === 0 ? 135 : 74, dragging.size + e.clientX - dragging.x)
                )
                set({ ...view, widths })
              }}
              onLostPointerCapture={() => drag(undefined)}
            />
          </div>
        ))}
      </div>
      {rows.map((q) => (
        <div key={q.id} className={'channel-entry ' + (q === selected ? 'is-selected' : '')}>
          <Checkbox
            aria-label={'选择 ' + q.model + ' ' + q.channel}
            checked={checked.includes(q.id)}
            onCheckedChange={(v) => toggle(q.id, v === true)}
          />
          <Button
            variant="ghost"
            aria-pressed={q === selected}
            className="market-row"
            style={{ gridTemplateColumns }}
            onClick={() => select(q)}
          >
            {fieldsVisible.map((i) => (
              <span key={i}>{cell(q, i)}</span>
            ))}
          </Button>
        </div>
      ))}
    </div>
  )
}
