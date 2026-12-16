import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'
import { Button } from './button'
import { CalendarDays, ChevronLeft, ChevronRight } from './icons'
import { Input } from './input'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from './popover'

interface DateFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  withTime?: boolean
}

const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const validTime = /^([01]\d|2[0-3]):[0-5]\d$/
const pad = (part: number): string => String(part).padStart(2, '0')

// Work in local calendar days. UTC conversion can move midnight into the previous day.
function dayString(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null
  const date = new Date(`${value}T12:00`)
  return dayString(date) === value ? date : null
}

function shiftMonth(date: Date, amount: number): Date {
  const next = new Date(date)
  next.setMonth(next.getMonth() + amount + 1, 0)
  next.setDate(Math.min(date.getDate(), next.getDate()))
  return next
}

function Calendar({ value, withTime, onChange }: Omit<DateFieldProps, 'label'>): ReactElement {
  const [cursor, setCursor] = useState(() => parseDay(value.slice(0, 10)) ?? new Date())
  const [time, setTime] = useState(value.slice(11, 16) || '00:00')
  const current = useRef<HTMLButtonElement>(null)
  const moveFocus = useRef(false)
  const first = new Date(cursor)
  first.setDate(1)
  first.setDate(1 - ((first.getDay() + 6) % 7))
  const today = dayString(new Date())
  const active = dayString(cursor)

  useLayoutEffect(() => {
    if (moveFocus.current) current.current?.focus()
    moveFocus.current = false
  }, [cursor])

  const navigate = (event: KeyboardEvent): void => {
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7
    }
    const next = new Date(cursor)
    if (event.key in offsets) next.setDate(cursor.getDate() + offsets[event.key])
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      const direction = event.key === 'PageUp' ? -1 : 1
      next.setTime(shiftMonth(cursor, direction * (event.shiftKey ? 12 : 1)).getTime())
    } else return
    event.preventDefault()
    if (next.getFullYear() < 1 || next.getFullYear() > 9999) return
    moveFocus.current = true
    setCursor(next)
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="icon"
          aria-label="上个月"
          disabled={active.startsWith('0001-01')}
          onClick={() => setCursor(shiftMonth(cursor, -1))}
        >
          <ChevronLeft size={16} />
        </Button>
        <strong className="text-sm" aria-live="polite">
          {cursor.getFullYear()} 年 {cursor.getMonth() + 1} 月
        </strong>
        <Button
          variant="ghost"
          size="icon"
          aria-label="下个月"
          disabled={active.startsWith('9999-12')}
          onClick={() => setCursor(shiftMonth(cursor, 1))}
        >
          <ChevronRight size={16} />
        </Button>
      </div>
      <div className="tm-calendar-days" onKeyDown={navigate}>
        {weekdays.map((day) => (
          <span key={day} aria-hidden>
            {day}
          </span>
        ))}
        {Array.from({ length: 42 }, (_, index) => {
          const date = new Date(first)
          date.setDate(first.getDate() + index)
          const key = dayString(date)
          const selected = key === active
          return (
            <Button
              key={key}
              ref={selected ? current : undefined}
              variant={selected ? 'default' : 'ghost'}
              size="icon"
              tabIndex={selected ? 0 : -1}
              disabled={date.getFullYear() < 1 || date.getFullYear() > 9999}
              aria-label={key}
              aria-pressed={selected}
              aria-current={key === today ? 'date' : undefined}
              data-outside={date.getMonth() !== cursor.getMonth() || undefined}
              onClick={() => (withTime ? setCursor(date) : onChange(key))}
            >
              {date.getDate()}
            </Button>
          )
        })}
      </div>
      {withTime && (
        <label className="flex items-center justify-between text-xs">
          时间
          <Input
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-label="时分"
            placeholder="HH:mm"
            maxLength={5}
            className="w-20 text-center tabular-nums"
            aria-invalid={!validTime.test(time)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && validTime.test(time)) onChange(`${active}T${time}`)
            }}
          />
        </label>
      )}
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" onClick={() => onChange('')}>
          清空
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          onClick={() => (withTime ? setCursor(new Date()) : onChange(today))}
        >
          今天
        </Button>
        {withTime && (
          <Button
            size="sm"
            disabled={!validTime.test(time)}
            onClick={() => onChange(`${active}T${time}`)}
          >
            确定
          </Button>
        )}
      </div>
    </>
  )
}

export function DateField({
  label,
  value,
  onChange,
  withTime = false
}: DateFieldProps): ReactElement {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const length = withTime ? 16 : 10
  const edit = (text: string): void => {
    const next = text.replace(' ', 'T')
    if (
      !text ||
      (next.length === length &&
        parseDay(next.slice(0, 10)) &&
        (!withTime || (next[10] === 'T' && validTime.test(next.slice(11)))))
    ) {
      setDraft(null)
      onChange(next)
    } else {
      // Keep partially typed dates out of filters, stored preferences and IPC requests.
      setDraft(text)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverAnchor asChild>
        <div className="tm-date-field" data-invalid={draft?.length === length || undefined}>
          <Input
            aria-label={label}
            aria-invalid={draft?.length === length}
            value={draft ?? value}
            maxLength={length}
            placeholder={withTime ? 'YYYY-MM-DD HH:mm' : label}
            title={withTime ? 'YYYY-MM-DD HH:mm' : 'YYYY-MM-DD'}
            onChange={(event) => edit(event.target.value)}
            onBlur={() => setDraft(null)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' && event.altKey) {
                event.preventDefault()
                setOpen(true)
              }
              if (event.key === 'Escape' && draft !== null) {
                event.preventDefault()
                event.stopPropagation()
                setDraft(null)
              }
            }}
          />
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="打开日历"
              aria-description={label}
              title={`选择${label}`}
            >
              <CalendarDays size={16} className="text-primary" />
            </Button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent
        className="tm-calendar"
        align="end"
        collisionPadding={8}
        aria-label={`${label}日历`}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          if (event.target instanceof HTMLElement) {
            event.target.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
          }
        }}
      >
        <Calendar
          value={value}
          withTime={withTime}
          onChange={(next) => {
            setDraft(null)
            onChange(next)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
