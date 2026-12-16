import React, { useRef } from 'react'
import { ScrollArea } from '../ui/scroll-area'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { ExportContactType } from '../../../../shared/export'
import { Button, Checkbox, Input, Tabs, TabsList, TabsTrigger } from '../ui'
import { Check, Search } from '../ui/icons'
import type { Contact } from './exportTypes'
import { displayName } from './exportUtils'

interface ExportContactPanelProps {
  contacts: Contact[]
  filteredContacts: Contact[]
  activeContact: Contact | null
  selectedContactIds: string[]
  selectionMode: boolean
  exportAll: boolean
  allContactTypes: ExportContactType[]
  exportRunning: boolean
  selectionLimit: number
  contactFilter: string
  contactType: 'all' | 'group' | 'user'
  onContactFilterChange: (value: string) => void
  onContactTypeChange: (value: 'all' | 'group' | 'user') => void
  onSelectContact: (contact: Contact) => void
  onCompleteSelection: () => void
  onExportAll: () => void
  onToggleAllContactType: (type: ExportContactType) => void
}

interface ExportContactRowProps {
  contact: Contact
  active: boolean
  pressed: boolean
  selected: boolean
  showSelection: boolean
  disabled: boolean
  style?: React.CSSProperties
  onSelect: (contact: Contact) => void
}

function ExportContactRow({
  contact,
  active,
  pressed,
  selected,
  showSelection,
  disabled,
  style,
  onSelect
}: ExportContactRowProps): React.ReactElement {
  const name = displayName(contact)

  return (
    <button
      type="button"
      className={`${style ? 'absolute left-0 top-0 ' : ''}flex w-full items-center gap-2.5 rounded-lg border-0 px-2 py-[11px] text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        active
          ? 'bg-accent text-accent-foreground'
          : pressed && showSelection
            ? 'bg-primary/10 text-primary'
            : 'bg-transparent text-foreground hover:bg-surface'
      }`}
      style={style}
      onClick={() => onSelect(contact)}
      disabled={disabled}
      aria-pressed={pressed}
    >
      <span className="grid h-[38px] w-[38px] shrink-0 place-items-center overflow-hidden rounded-lg bg-primary/10 font-bold text-primary">
        {contact.avatar ? (
          <img className="h-full w-full object-cover" src={contact.avatar} alt="" />
        ) : (
          name.slice(0, 1)
        )}
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[13px]">
          {name}
        </strong>
        <small className="truncate text-[11px] text-muted-foreground">
          {contact.type === 'group'
            ? '群聊'
            : contact.wechatId
              ? `联系人 · 微信号: ${contact.wechatId}`
              : '联系人'}
        </small>
      </span>
      {showSelection && (
        <span
          className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md text-primary-foreground ${
            selected ? 'bg-primary' : 'bg-foreground/10'
          }`}
          aria-hidden
        >
          {selected && <Check size={14} strokeWidth={3} />}
        </span>
      )}
    </button>
  )
}

export function ExportContactPanel({
  contacts,
  filteredContacts,
  activeContact,
  selectedContactIds,
  selectionMode,
  exportAll,
  allContactTypes,
  exportRunning,
  selectionLimit,
  contactFilter,
  contactType,
  onContactFilterChange,
  onContactTypeChange,
  onSelectContact,
  onCompleteSelection,
  onExportAll,
  onToggleAllContactType
}: ExportContactPanelProps): React.ReactElement {
  const virtualizeContacts = filteredContacts.length >= 100
  const contactListRef = useRef<HTMLDivElement>(null)
  // TanStack Virtual owns mutable measurements, so React Compiler must skip this hook.
  // eslint-disable-next-line react-hooks/incompatible-library
  const contactVirtualizer = useVirtualizer({
    count: virtualizeContacts ? filteredContacts.length : 0,
    getScrollElement: () => contactListRef.current,
    estimateSize: () => 60,
    getItemKey: (index) => filteredContacts[index]?.md5 || index,
    overscan: 10
  })
  const groupCount = contacts.filter((contact) => contact.type === 'group').length
  const userCount = contacts.length - groupCount
  const selectedAllCount =
    (allContactTypes.includes('group') ? groupCount : 0) +
    (allContactTypes.includes('user') ? userCount : 0)

  return (
    <aside className="flex min-h-0 min-w-0 flex-col bg-surface-muted">
      <div className="px-4 pb-3 pt-4">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="text-[17px] font-bold tracking-normal text-foreground">选择聊天</h2>
          <span className="whitespace-nowrap rounded-md bg-surface px-2 py-1 text-[11px] text-muted-foreground">
            共 {contacts.length.toLocaleString()} 个
          </span>
        </div>
        <label className="relative block">
          <span
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          >
            <Search size={16} className="block" />
          </span>
          <Input
            className="h-control-standard pl-8 pr-2 text-[13px]"
            value={contactFilter}
            onChange={(event) => onContactFilterChange(event.target.value)}
            placeholder="搜索群聊、联系人或 wxid"
            aria-label="搜索聊天"
          />
        </label>
        <Tabs
          className="mt-3"
          value={contactType}
          onValueChange={(value) => onContactTypeChange(value as 'all' | 'group' | 'user')}
        >
          <TabsList className="grid w-full grid-cols-3 bg-muted">
            {(
              [
                ['all', '全部'],
                ['group', '群聊'],
                ['user', '联系人']
              ] as const
            ).map(([value, label]) => (
              <TabsTrigger
                key={value}
                className="w-full data-[state=active]:text-primary"
                value={value}
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Button
          variant="secondary"
          className={`mt-2.5 !h-auto w-full justify-between gap-3 rounded-lg px-2.5 py-2 text-left ${
            exportAll
              ? 'bg-accent text-accent-foreground hover:bg-accent'
              : 'bg-surface hover:bg-muted'
          }`}
          aria-pressed={exportAll}
          onClick={onExportAll}
        >
          <span className="grid min-w-0 gap-0.5">
            <strong className="text-xs">全部导出</strong>
            <small className="text-[10px] font-normal text-muted-foreground">
              群聊和联系人按会话归档
            </small>
          </span>
          <b className="text-[11px] text-muted-foreground">
            {(exportAll ? selectedAllCount : contacts.length).toLocaleString()}
          </b>
        </Button>
        {exportAll && (
          <div className="mt-2 grid grid-cols-2 gap-2" aria-label="全部导出范围">
            {(
              [
                ['group', '群聊'],
                ['user', '联系人']
              ] as const
            ).map(([type, label]) => {
              const count = type === 'group' ? groupCount : userCount
              const checked = allContactTypes.includes(type)
              return (
                <label
                  className={`grid min-w-0 cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 rounded-lg p-2 text-[11px] ${checked ? 'bg-accent text-accent-foreground' : 'bg-surface text-muted-foreground'}`}
                  key={type}
                >
                  <Checkbox
                    aria-label={`导出全部${label}`}
                    checked={checked}
                    disabled={
                      exportRunning || (allContactTypes.length === 1 && allContactTypes[0] === type)
                    }
                    onCheckedChange={() => onToggleAllContactType(type)}
                  />
                  <span>{label}</span>
                  <b className="text-[10px] text-muted-foreground">{count.toLocaleString()}</b>
                </label>
              )
            })}
          </div>
        )}
      </div>

      {exportAll ? (
        <div className="mx-4 rounded-lg bg-accent px-3 py-2 text-[11px] leading-[17px] text-accent-foreground">
          已选择 {allContactTypes.includes('group') ? `全部群聊 ${groupCount} 个` : ''}
          {allContactTypes.length === 2 ? '和' : ''}
          {allContactTypes.includes('user') ? `全部联系人 ${userCount} 个` : ''}
          ；点击单个聊天可切换回指定导出
        </div>
      ) : selectionMode ? (
        <div className="mx-4 flex items-center justify-between rounded-lg bg-accent px-3 py-2 text-xs text-accent-foreground">
          <span>
            已选 {selectedContactIds.length} / {selectionLimit} 个
          </span>
          <Button className="h-auto p-0 text-xs" variant="link" onClick={onCompleteSelection}>
            完成
          </Button>
        </div>
      ) : null}

      <ScrollArea
        className="min-h-0 flex-1"
        viewportProps={{ ref: contactListRef, className: 'export-contact-list p-2' }}
      >
        {virtualizeContacts ? (
          <div
            className="relative w-full"
            style={{ height: `${contactVirtualizer.getTotalSize()}px` }}
          >
            {contactVirtualizer.getVirtualItems().map((virtualItem) => {
              const contact = filteredContacts[virtualItem.index]
              if (!contact) return null
              const selected = selectedContactIds.includes(contact.md5)
              const selectedByAll = exportAll && allContactTypes.includes(contact.type)
              const visuallySelected = exportAll ? selectedByAll : selected
              const atLimit =
                !exportAll &&
                selectionMode &&
                !selected &&
                selectedContactIds.length >= selectionLimit
              return (
                <ExportContactRow
                  key={virtualItem.key}
                  contact={contact}
                  active={!exportAll && activeContact?.md5 === contact.md5}
                  pressed={visuallySelected}
                  selected={selected}
                  showSelection={!exportAll && selectionMode}
                  disabled={atLimit}
                  style={{
                    height: `${virtualItem.size}px`,
                    transform: `translateY(${virtualItem.start}px)`
                  }}
                  onSelect={onSelectContact}
                />
              )
            })}
          </div>
        ) : (
          filteredContacts.map((contact) => {
            const selected = selectedContactIds.includes(contact.md5)
            const selectedByAll = exportAll && allContactTypes.includes(contact.type)
            const visuallySelected = exportAll ? selectedByAll : selected
            const atLimit =
              !exportAll &&
              selectionMode &&
              !selected &&
              selectedContactIds.length >= selectionLimit
            return (
              <ExportContactRow
                key={contact.md5}
                contact={contact}
                active={!exportAll && activeContact?.md5 === contact.md5}
                pressed={visuallySelected}
                selected={selected}
                showSelection={!exportAll && selectionMode}
                disabled={atLimit}
                onSelect={onSelectContact}
              />
            )
          })
        )}
      </ScrollArea>
    </aside>
  )
}
