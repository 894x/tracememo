import { ScrollAreaRoot, ScrollAreaViewport, ScrollBar } from './scroll-area'
import { Check, ChevronDown, ListChecks } from './icons'
import * as React from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'
import { cn } from '../../lib/cn'

const SelectIconContext = React.createContext<React.ReactNode>(null)

function Select({
  icon,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root> & {
  icon?: React.ReactNode
}): React.ReactElement {
  return (
    <SelectIconContext.Provider value={icon}>
      <SelectPrimitive.Root {...props} />
    </SelectIconContext.Provider>
  )
}

const SelectGroup = SelectPrimitive.Group

// Radix portals ItemText into Value. Keep the glyph inside ItemText so a selection
// carries its own icon into the trigger without changing typeahead or form text.
function SelectEntry({
  icon,
  children
}: {
  icon?: React.ReactNode
  children: React.ReactNode
}): React.ReactElement {
  const fallback = React.useContext(SelectIconContext)
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span
        data-select-icon=""
        aria-hidden="true"
        className="grid h-4 w-4 shrink-0 place-items-center"
      >
        {icon ?? fallback ?? <ListChecks size={16} />}
      </span>
      <span data-select-label="" className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">
        {children}
      </span>
    </span>
  )
}

const SelectValue = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Value>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Value>
>(({ placeholder, ...props }, ref) => (
  <SelectPrimitive.Value
    ref={ref}
    data-select-value=""
    placeholder={<SelectEntry>{placeholder}</SelectEntry>}
    {...props}
  />
))
SelectValue.displayName = SelectPrimitive.Value.displayName

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    data-select-trigger=""
    className={cn(
      'flex min-h-[var(--tm-control-height-form)] min-w-0 w-full items-center gap-1.5 rounded-md border-0 bg-secondary px-2.5 py-1 text-left text-[13px] text-foreground transition-colors duration-fast ease-tm-standard hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:bg-destructive/10 aria-[invalid=true]:text-destructive disabled:cursor-not-allowed disabled:bg-disabled-surface disabled:text-disabled-foreground disabled:opacity-100 data-[placeholder]:text-muted-foreground [&>[data-select-value]]:min-w-0 [&>[data-select-value]]:flex-1',
      className
    )}
    {...props}
  >
    {children}
    <span aria-hidden="true" className="ml-auto flex h-4 w-4 shrink-0 items-center justify-center">
      <ChevronDown size={16} />
    </span>
  </SelectPrimitive.Trigger>
))
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = 'popper', ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      position={position}
      data-select-content=""
      sideOffset={4}
      collisionPadding={8}
      className={cn(
        'relative z-modal overflow-hidden rounded-lg bg-surface-elevated text-foreground shadow-popover',
        position === 'popper' &&
          'w-[max(11rem,var(--radix-select-trigger-width))] max-w-[var(--radix-select-content-available-width)]',
        className
      )}
      {...props}
    >
      <ScrollAreaRoot className="relative overflow-hidden">
        {/* Radix must measure and scroll the same element that receives keyboard navigation. */}
        <SelectPrimitive.Viewport asChild>
          <ScrollAreaViewport className="tm-scroll-viewport max-h-[min(24rem,var(--radix-select-content-available-height))] p-1">
            {children}
          </ScrollAreaViewport>
        </SelectPrimitive.Viewport>
        <ScrollBar />
      </ScrollAreaRoot>
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
))
SelectContent.displayName = SelectPrimitive.Content.displayName

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn('px-2 py-1.5 text-xs font-semibold text-muted-foreground', className)}
    {...props}
  />
))
SelectLabel.displayName = SelectPrimitive.Label.displayName

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item> & { icon?: React.ReactNode }
>(({ className, icon, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      'relative flex min-h-8 w-full min-w-0 cursor-pointer select-none items-center rounded-md py-1.5 pl-2 pr-8 text-[13px] leading-5 outline-none transition-colors duration-fast ease-tm-standard [&>span]:min-w-0 data-[state=checked]:font-medium data-[state=checked]:text-accent-foreground data-[state=checked]:bg-accent data-[highlighted]:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[disabled]:pointer-events-none data-[disabled]:text-disabled-foreground data-[disabled]:opacity-100',
      className
    )}
    {...props}
  >
    <SelectPrimitive.ItemIndicator className="absolute right-2 flex h-3.5 w-3.5 items-center justify-center text-primary">
      <Check size={15} />
    </SelectPrimitive.ItemIndicator>
    <SelectPrimitive.ItemText>
      <SelectEntry icon={icon}>{children}</SelectEntry>
    </SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
))
SelectItem.displayName = SelectPrimitive.Item.displayName

const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator ref={ref} className={cn('h-2', className)} {...props} />
))
SelectSeparator.displayName = SelectPrimitive.Separator.displayName

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator
}
