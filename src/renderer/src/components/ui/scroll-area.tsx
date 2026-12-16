import * as React from 'react'
import * as ScrollAreaPrimitive from '@radix-ui/react-scroll-area'
import { cn } from '../../lib/cn'

export const ScrollAreaRoot = React.forwardRef<
  React.ElementRef<typeof ScrollAreaPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root>
>((props, ref) => (
  <ScrollAreaPrimitive.Root ref={ref} type="scroll" scrollHideDelay={650} {...props} />
))
ScrollAreaRoot.displayName = 'ScrollAreaRoot'

export const ScrollAreaViewport = ScrollAreaPrimitive.Viewport

type ViewportProps = React.ComponentPropsWithRef<typeof ScrollAreaViewport>

export const ScrollArea = React.forwardRef<
  React.ElementRef<typeof ScrollAreaRoot>,
  React.ComponentPropsWithoutRef<typeof ScrollAreaRoot> & { viewportProps?: ViewportProps }
>(({ className, children, viewportProps, ...props }, ref) => (
  <ScrollAreaRoot ref={ref} className={cn('relative overflow-hidden', className)} {...props}>
    <ScrollAreaViewport
      {...viewportProps}
      className={cn('tm-scroll-viewport h-full rounded-[inherit]', viewportProps?.className)}
    >
      {children}
    </ScrollAreaViewport>
    <ScrollBar />
  </ScrollAreaRoot>
))
ScrollArea.displayName = 'ScrollArea'

export const ScrollBar = React.forwardRef<
  React.ElementRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>,
  React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>
>(({ className, orientation = 'vertical', ...props }, ref) => (
  <ScrollAreaPrimitive.ScrollAreaScrollbar
    ref={ref}
    orientation={orientation}
    forceMount
    className={cn('tm-scroll-rail flex touch-none select-none', className)}
    {...props}
  >
    <ScrollAreaPrimitive.ScrollAreaThumb className="relative flex-1 rounded-full" />
  </ScrollAreaPrimitive.ScrollAreaScrollbar>
))
ScrollBar.displayName = 'ScrollBar'
