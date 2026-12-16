import type { ReactElement, ReactNode, SVGProps } from 'react'
import { cn } from '../../lib/cn'

export interface CuteIconProps extends SVGProps<SVGSVGElement> {
  size?: number | string
  strokeWidth?: number | string
}

function createCuteIcon(
  name: string,
  render: (strokeWidth: number | string) => ReactNode,
  defaultStrokeWidth = 2.25
): (props: CuteIconProps) => ReactElement {
  function CuteIcon({
    size,
    strokeWidth = defaultStrokeWidth,
    className,
    ...props
  }: CuteIconProps): ReactElement {
    const labelled = Boolean(props['aria-label'] || props['aria-labelledby'])
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={size ?? 24}
        height={size ?? 24}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden={labelled ? undefined : true}
        data-cute-icon={name}
        className={cn('cute-icon shrink-0', className)}
        {...props}
      >
        {render(strokeWidth)}
      </svg>
    )
  }
  CuteIcon.displayName = `Cute${name}Icon`
  return CuteIcon
}

/* ============================================================
   BRAND, THEME & NAVIGATION
   ============================================================ */

export const Sun = createCuteIcon('Sun', () => (
  <>
    <circle className="icon-detail" cx="12" cy="12" r="4.8" fill="currentColor" fillOpacity="0.8" />
    <circle cx="12" cy="3" r="1.45" fill="currentColor" stroke="none" />
    <circle cx="12" cy="21" r="1.45" fill="currentColor" stroke="none" />
    <circle cx="3" cy="12" r="1.45" fill="currentColor" stroke="none" />
    <circle cx="21" cy="12" r="1.45" fill="currentColor" stroke="none" />
    <circle cx="5.6" cy="5.6" r="1.35" fill="currentColor" stroke="none" opacity="0.88" />
    <circle cx="18.4" cy="5.6" r="1.35" fill="currentColor" stroke="none" opacity="0.88" />
    <circle cx="5.6" cy="18.4" r="1.35" fill="currentColor" stroke="none" opacity="0.88" />
    <circle cx="18.4" cy="18.4" r="1.35" fill="currentColor" stroke="none" opacity="0.88" />
  </>
))
export const SunIcon = Sun

export const Moon = createCuteIcon('Moon', () => (
  <>
    <path
      d="M19.5 14.4A7.6 7.6 0 0 1 9.6 4.5a.7.7 0 0 0-.8-.9A8.5 8.5 0 1 0 20.4 15.2a.7.7 0 0 0-.9-.8Z"
      fill="currentColor"
      fillOpacity="0.24"
    />
    <path
      className="icon-detail"
      d="M17.4 3.6c.35 1.65 1.25 2.55 2.9 2.9-1.65.35-2.55 1.25-2.9 2.9-.35-1.65-1.25-2.55-2.9-2.9 1.65-.35 2.55-1.25 2.9-2.9Z"
      fill="currentColor"
      stroke="none"
    />
  </>
))
export const MoonIcon = Moon

export const Monitor = createCuteIcon('Monitor', () => (
  <>
    <rect
      x="2.8"
      y="3.8"
      width="18.4"
      height="12.6"
      rx="4"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <circle className="icon-detail" cx="12" cy="13.4" r="1.1" fill="currentColor" stroke="none" />
    <path d="M12 16.4v3.4" />
    <path d="M8.2 20h7.6" />
  </>
))
export const MonitorIcon = Monitor

export const GitHubIcon = createCuteIcon('GitHub', () => (
  <>
    <path
      d="M5.6 9.3c-.45-1.8-.2-3.65.8-4.7 1.35.2 2.7.9 3.6 1.75a8.6 8.6 0 0 1 4 0c.9-.85 2.25-1.55 3.6-1.75 1 1.05 1.25 2.9.8 4.7a6.6 6.6 0 0 1 1.6 4.3c0 3.9-3.1 6.4-8 6.4s-8-2.5-8-6.4c0-1.65.58-3.15 1.6-4.3Z"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <circle cx="9.2" cy="13.3" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="14.8" cy="13.3" r="1.3" fill="currentColor" stroke="none" />
    <path d="M10.7 16.1c.7.65 1.9.65 2.6 0" strokeWidth="1.9" />
  </>
))

export const Fingerprint = createCuteIcon(
  'Fingerprint',
  () => (
    <>
      <circle cx="12" cy="12" r="9.4" fill="currentColor" fillOpacity="0.13" stroke="none" />
      <path d="M5.2 9.4a7.7 7.7 0 0 1 14 2.1" />
      <path d="M6.4 17.5 7.2 12a5 5 0 0 1 9.8.6l-.6 3.3" />
      <path d="M9.7 13.4a2.4 2.4 0 0 1 4.6.6l-.8 4.5" />
      <path d="M11.6 14.8 10.7 20" />
    </>
  ),
  2.35
)
export const FingerprintIcon = Fingerprint

export const BookOpen = createCuteIcon('BookOpen', () => (
  <>
    <path
      d="M12 6.8c-1.8-1.55-4.35-2.2-7.35-2A1.8 1.8 0 0 0 3 6.6v10.1c0 1 .8 1.8 1.8 1.8 2.8-.1 5.3.5 7.2 2V6.8Z"
      fill="currentColor"
      fillOpacity="0.24"
    />
    <path
      className="icon-detail"
      d="M12 6.8c1.8-1.55 4.35-2.2 7.35-2A1.8 1.8 0 0 1 21 6.6v10.1c0 1-.8 1.8-1.8 1.8-2.8-.1-5.3.5-7.2 2V6.8Z"
      fill="currentColor"
      fillOpacity="0.32"
    />
  </>
))
export const BookOpenIcon = BookOpen

export const Clock = createCuteIcon('Clock', () => (
  <>
    <circle cx="12" cy="12" r="8.8" fill="currentColor" fillOpacity="0.2" />
    <path d="M12 7.6V12l3.1 2.2" />
    <circle cx="12" cy="12" r="1.35" fill="currentColor" stroke="none" />
  </>
))

export const Clock3 = createCuteIcon('Clock3', () => (
  <>
    <circle cx="12" cy="12" r="8.8" fill="currentColor" fillOpacity="0.2" />
    <path d="M12 7.4V12h3.8" />
    <circle cx="12" cy="12" r="1.35" fill="currentColor" stroke="none" />
  </>
))
export const Clock3Icon = Clock3

export const Headset = createCuteIcon('Headset', () => (
  <>
    <path d="M4.8 13v-1.2a7.2 7.2 0 0 1 14.4 0V13" />
    <rect
      x="2.8"
      y="11.2"
      width="4.2"
      height="6.4"
      rx="2.1"
      fill="currentColor"
      fillOpacity="0.26"
    />
    <rect
      x="17"
      y="11.2"
      width="4.2"
      height="6.4"
      rx="2.1"
      fill="currentColor"
      fillOpacity="0.26"
    />
    <path d="M19 17.5a3.4 3.4 0 0 1-3.4 3.1h-2.1" />
    <circle cx="12.6" cy="20.6" r="1.45" fill="currentColor" stroke="none" />
  </>
))

export const Link2 = createCuteIcon(
  'Link2',
  () => (
    <>
      <path d="M9.4 7.6H7.2a4.4 4.4 0 0 0 0 8.8h2.2" />
      <path d="M14.6 7.6h2.2a4.4 4.4 0 0 1 0 8.8h-2.2" />
      <rect x="8.2" y="10.7" width="7.6" height="2.6" rx="1.3" fill="currentColor" stroke="none" />
    </>
  ),
  2.4
)

export const Ellipsis = createCuteIcon('Ellipsis', () => (
  <>
    <circle cx="5.6" cy="12" r="2.1" fill="currentColor" stroke="none" opacity="0.72" />
    <circle cx="12" cy="12" r="2.25" fill="currentColor" stroke="none" />
    <circle cx="18.4" cy="12" r="2.1" fill="currentColor" stroke="none" opacity="0.72" />
  </>
))

export const Menu = createCuteIcon('Menu', () => (
  <>
    <rect x="3.5" y="5.2" width="17" height="2.9" rx="1.45" fill="currentColor" stroke="none" />
    <rect
      x="3.5"
      y="10.55"
      width="13.5"
      height="2.9"
      rx="1.45"
      fill="currentColor"
      stroke="none"
      opacity="0.82"
    />
    <rect x="3.5" y="15.9" width="17" height="2.9" rx="1.45" fill="currentColor" stroke="none" />
  </>
))

export const LogOut = createCuteIcon('LogOut', () => (
  <>
    <path
      d="M11 4.2H7.2a3.2 3.2 0 0 0-3.2 3.2v9.2a3.2 3.2 0 0 0 3.2 3.2H11"
      fill="currentColor"
      fillOpacity="0.16"
    />
    <path d="M10.5 12h9.2" />
    <path d="m16.2 8.4 3.8 3.6-3.8 3.6" />
  </>
))

/* ============================================================
   WORKBENCH, AUTH & BILLING
   ============================================================ */

export const KeyRound = createCuteIcon('KeyRound', () => (
  <>
    <circle cx="8.2" cy="15.4" r="4.7" fill="currentColor" fillOpacity="0.24" />
    <circle cx="7.6" cy="16" r="1.35" fill="currentColor" stroke="none" />
    <path d="m11.7 11.9 7.1-7.1" />
    <path d="m15.7 7.9 2.3 2.3" />
    <path d="m18.3 5.3 2.1 2.1" />
  </>
))
export const KeyRoundIcon = KeyRound

export const LockKeyhole = createCuteIcon('LockKeyhole', () => (
  <>
    <path d="M8.3 10.2V7.8a3.7 3.7 0 0 1 7.4 0v2.4" />
    <rect x="4.5" y="10" width="15" height="10.6" rx="4.2" fill="currentColor" fillOpacity="0.24" />
    <circle cx="12" cy="14.5" r="1.55" fill="currentColor" stroke="none" />
    <path d="M12 16v1.7" />
  </>
))

export const ShieldCheck = createCuteIcon('ShieldCheck', () => (
  <>
    <path
      d="M12 3.2c2.7 1.55 5.45 2 7.2 2.3.55.1.95.55.95 1.1v4.6c0 5.1-3.35 8.15-7.45 9.55a2.1 2.1 0 0 1-1.4 0C7.2 19.35 3.85 16.3 3.85 11.2V6.6c0-.55.4-1 .95-1.1 1.75-.3 4.5-.75 7.2-2.3Z"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <path d="m8.9 12.1 2.2 2.2 4.2-4.4" />
  </>
))
export const ShieldCheckIcon = ShieldCheck

export const UserRound = createCuteIcon('UserRound', () => (
  <>
    <circle cx="12" cy="7.8" r="3.9" fill="currentColor" fillOpacity="0.26" />
    <path
      d="M4.8 19.4c0-3.2 3.2-5.2 7.2-5.2s7.2 2 7.2 5.2a1.3 1.3 0 0 1-1.3 1.3H6.1a1.3 1.3 0 0 1-1.3-1.3Z"
      fill="currentColor"
      fillOpacity="0.2"
    />
  </>
))

export const Users = createCuteIcon('Users', () => (
  <>
    <circle cx="9.2" cy="8.2" r="3.4" fill="currentColor" fillOpacity="0.26" />
    <path
      d="M3.2 19.3c0-2.8 2.65-4.6 6-4.6s6 1.8 6 4.6a1.1 1.1 0 0 1-1.1 1.1H4.3a1.1 1.1 0 0 1-1.1-1.1Z"
      fill="currentColor"
      fillOpacity="0.2"
    />
    <circle cx="16.4" cy="9" r="2.5" fill="currentColor" fillOpacity="0.16" />
    <path d="M16.5 14.8c2.3.3 4.3 1.6 4.3 4.2" />
  </>
))

export const Ticket = createCuteIcon('Ticket', () => (
  <>
    <path
      d="M4.8 5.8h14.4a2 2 0 0 1 2 2v2.1a2.1 2.1 0 0 0 0 4.2v2.1a2 2 0 0 1-2 2H4.8a2 2 0 0 1-2-2v-2.1a2.1 2.1 0 0 0 0-4.2V7.8a2 2 0 0 1 2-2Z"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <circle cx="14.2" cy="9.7" r="1.15" fill="currentColor" stroke="none" />
    <circle cx="14.2" cy="14.3" r="1.15" fill="currentColor" stroke="none" />
  </>
))

export const Tickets = createCuteIcon('Tickets', () => (
  <>
    <path d="M6.4 7.6 15.8 4a2 2 0 0 1 2.55 1.15l.75 1.95" opacity="0.65" />
    <path
      d="M4.8 8.2h14.4a2 2 0 0 1 2 2v1.6a1.9 1.9 0 0 0 0 3.8v1.6a2 2 0 0 1-2 2H4.8a2 2 0 0 1-2-2v-1.6a1.9 1.9 0 0 0 0-3.8v-1.6a2 2 0 0 1 2-2Z"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <circle cx="14.4" cy="12" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="14.4" cy="15.5" r="1.1" fill="currentColor" stroke="none" />
  </>
))

export const WalletCards = createCuteIcon('WalletCards', () => (
  <>
    <path d="M5.6 7.5 14.8 4.4a2 2 0 0 1 2.55 1.25l.7 1.85" opacity="0.68" />
    <rect x="3" y="7.5" width="18" height="12.5" rx="4" fill="currentColor" fillOpacity="0.22" />
    <rect
      x="14.5"
      y="11.6"
      width="6.5"
      height="4.4"
      rx="2.2"
      fill="currentColor"
      fillOpacity="0.26"
    />
    <circle cx="16.9" cy="13.8" r="1.05" fill="currentColor" stroke="none" />
  </>
))

export const CalendarDays = createCuteIcon('CalendarDays', () => (
  <>
    <rect
      x="3.2"
      y="5.2"
      width="17.6"
      height="15.4"
      rx="4"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path d="M3.2 10.2h17.6" />
    <path d="M8.2 3.2v3.6" />
    <path d="M15.8 3.2v3.6" />
    <circle cx="8.2" cy="14" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="12" cy="14" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="15.8" cy="14" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="8.2" cy="17.4" r="1.2" fill="currentColor" stroke="none" opacity="0.7" />
    <circle cx="12" cy="17.4" r="1.2" fill="currentColor" stroke="none" opacity="0.7" />
  </>
))

export const CalendarRange = createCuteIcon('CalendarRange', () => (
  <>
    <rect
      x="3.2"
      y="5.2"
      width="17.6"
      height="15.4"
      rx="4"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path d="M3.2 10.2h17.6" />
    <path d="M8.2 3.2v3.6" />
    <path d="M15.8 3.2v3.6" />
    <rect x="6.8" y="12.8" width="10.4" height="2.6" rx="1.3" fill="currentColor" stroke="none" />
    <circle cx="8.2" cy="17.5" r="1.15" fill="currentColor" stroke="none" opacity="0.72" />
    <circle cx="12" cy="17.5" r="1.15" fill="currentColor" stroke="none" opacity="0.72" />
  </>
))

export const LayoutDashboard = createCuteIcon('LayoutDashboard', () => (
  <>
    <rect
      x="3.2"
      y="3.2"
      width="7.6"
      height="9.4"
      rx="2.8"
      fill="currentColor"
      fillOpacity="0.26"
    />
    <rect
      x="13.2"
      y="3.2"
      width="7.6"
      height="5.8"
      rx="2.6"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <rect
      x="13.2"
      y="11.4"
      width="7.6"
      height="9.4"
      rx="2.8"
      fill="currentColor"
      fillOpacity="0.26"
    />
    <rect x="3.2" y="15" width="7.6" height="5.8" rx="2.6" fill="currentColor" fillOpacity="0.18" />
  </>
))

export const Gauge = createCuteIcon('Gauge', () => (
  <>
    <path
      d="M4.2 17.8a8.8 8.8 0 1 1 15.6 0 2 2 0 0 1-1.75 1H5.95a2 2 0 0 1-1.75-1Z"
      fill="currentColor"
      fillOpacity="0.2"
    />
    <path d="m12 14.2 3.6-4.1" />
    <circle cx="12" cy="14.5" r="2" fill="currentColor" stroke="none" />
  </>
))
export const GaugeIcon = Gauge

export const CheckSquare = createCuteIcon('CheckSquare', () => (
  <>
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="currentColor" fillOpacity="0.22" />
    <path d="m8.3 12.2 2.5 2.5 5-5.2" />
  </>
))
export const CheckSquareIcon = CheckSquare

export const SlidersHorizontal = createCuteIcon('SlidersHorizontal', () => (
  <>
    <path d="M4 7.5h16" opacity="0.55" />
    <circle cx="9.2" cy="7.5" r="2.5" fill="currentColor" />
    <path d="M4 16.5h16" opacity="0.55" />
    <circle className="icon-detail" cx="15" cy="16.5" r="2.5" fill="currentColor" />
  </>
))
export const SlidersHorizontalIcon = SlidersHorizontal

export const Cpu = createCuteIcon('Cpu', () => (
  <>
    <rect
      x="6.2"
      y="6.2"
      width="11.6"
      height="11.6"
      rx="3.4"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <rect x="9.6" y="9.6" width="4.8" height="4.8" rx="1.5" fill="currentColor" stroke="none" />
    <path d="M9.6 3.2v2.4M14.4 3.2v2.4M9.6 18.4v2.4M14.4 18.4v2.4M3.2 9.6h2.4M3.2 14.4h2.4M18.4 9.6h2.4M18.4 14.4h2.4" />
  </>
))
export const CpuIcon = Cpu

/* ============================================================
   STATUS, EXECUTION & TELEMETRY
   ============================================================ */

export const CheckCircle2 = createCuteIcon('CheckCircle2', () => (
  <>
    <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.24" />
    <path d="m8.6 12.2 2.3 2.3 4.6-4.8" />
  </>
))
export const CheckCircle2Icon = CheckCircle2

export const XCircle = createCuteIcon('XCircle', () => (
  <>
    <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.24" />
    <path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6" />
  </>
))
export const XCircleIcon = XCircle

export const AlertTriangle = createCuteIcon('AlertTriangle', () => (
  <>
    <path
      d="M10.1 4.6 3.5 16.3a2.4 2.4 0 0 0 2.1 3.6h12.8a2.4 2.4 0 0 0 2.1-3.6L13.9 4.6a2.2 2.2 0 0 0-3.8 0Z"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <path d="M12 9.5v3.7" />
    <circle cx="12" cy="16.4" r="1.25" fill="currentColor" stroke="none" />
  </>
))
export const AlertTriangleIcon = AlertTriangle

export const StopCircle = createCuteIcon('StopCircle', () => (
  <>
    <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.22" />
    <rect x="8.8" y="8.8" width="6.4" height="6.4" rx="2" fill="currentColor" stroke="none" />
  </>
))
export const StopCircleIcon = StopCircle

export const CirclePlay = createCuteIcon('CirclePlay', () => (
  <>
    <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.22" />
    <path
      d="M10.4 8.8c0-.7.75-1.15 1.38-.8l4.9 2.95a.92.92 0 0 1 0 1.6l-4.9 2.95c-.63.35-1.38-.1-1.38-.8V8.8Z"
      fill="currentColor"
      stroke="none"
    />
  </>
))

export const Loader2 = createCuteIcon(
  'Loader2',
  () => (
    <>
      <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" strokeWidth="2.7" />
      <circle cx="18.3" cy="17.8" r="1.55" fill="currentColor" stroke="none" opacity="0.62" />
      <circle cx="12" cy="20.4" r="1.3" fill="currentColor" stroke="none" opacity="0.34" />
      <circle cx="5.9" cy="17.8" r="1.05" fill="currentColor" stroke="none" opacity="0.18" />
    </>
  ),
  2.6
)
export const Loader2Icon = Loader2

export const Activity = createCuteIcon(
  'Activity',
  () => (
    <>
      <rect
        x="2.6"
        y="4.8"
        width="18.8"
        height="14.4"
        rx="4.5"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="none"
      />
      <path d="M3.2 12.5h3.5l2.3-5.8 4.2 10.6 2.6-4.8h5" />
    </>
  ),
  2.35
)
export const ActivityIcon = Activity

export const Terminal = createCuteIcon('Terminal', () => (
  <>
    <rect x="3" y="4.2" width="18" height="15.6" rx="4.4" fill="currentColor" fillOpacity="0.2" />
    <path d="m7.8 9.6 2.8 2.4-2.8 2.4" />
    <path d="M12.6 14.6h3.8" />
  </>
))
export const TerminalIcon = Terminal

/* ============================================================
   ACTIONS, CONTROLS & ARROWS
   ============================================================ */

export const Check = createCuteIcon('Check', () => <path d="M5 12.8 9.6 17.3 19.2 7.4" />, 2.6)
export const CheckIcon = Check

export const X = createCuteIcon(
  'X',
  () => (
    <>
      <path d="M6.5 6.5 17.5 17.5" />
      <path d="M17.5 6.5 6.5 17.5" />
    </>
  ),
  2.6
)
export const XIcon = X

export const Plus = createCuteIcon(
  'Plus',
  () => (
    <>
      <path d="M12 5.4v13.2" />
      <path d="M5.4 12h13.2" />
    </>
  ),
  2.6
)
export const PlusIcon = Plus

export const ArrowLeft = createCuteIcon(
  'ArrowLeft',
  () => (
    <>
      <path d="M18.8 12H5.8" />
      <path d="m10.8 7-5.3 5 5.3 5" />
    </>
  ),
  2.45
)
export const ArrowLeftIcon = ArrowLeft

export const ArrowRight = createCuteIcon(
  'ArrowRight',
  () => (
    <>
      <path d="M5.2 12h13" />
      <path d="m13.2 7 5.3 5-5.3 5" />
    </>
  ),
  2.45
)
export const ArrowRightIcon = ArrowRight

export const ArrowUpRight = createCuteIcon(
  'ArrowUpRight',
  () => (
    <>
      <path d="M7.2 16.8 16.8 7.2" />
      <path d="M9.6 6.8h7.6v7.6" />
    </>
  ),
  2.45
)
export const ArrowUpRightIcon = ArrowUpRight

export const ChevronDown = createCuteIcon(
  'ChevronDown',
  () => <path d="m6.5 9.5 5.5 5.4 5.5-5.4" />,
  2.5
)
export const ChevronDownIcon = ChevronDown

export const ChevronUp = createCuteIcon(
  'ChevronUp',
  () => <path d="m6.5 14.5 5.5-5.4 5.5 5.4" />,
  2.5
)
export const ChevronUpIcon = ChevronUp

export const ChevronLeft = createCuteIcon(
  'ChevronLeft',
  () => <path d="m14.5 6.5-5.4 5.5 5.4 5.5" />,
  2.5
)
export const ChevronLeftIcon = ChevronLeft

export const ChevronRight = createCuteIcon(
  'ChevronRight',
  () => <path d="m9.5 6.5 5.4 5.5-5.4 5.5" />,
  2.5
)
export const ChevronRightIcon = ChevronRight

export const RefreshCw = createCuteIcon(
  'RefreshCw',
  () => (
    <>
      <path d="M19.2 10.2A7.6 7.6 0 0 0 6 7.4" />
      <path d="M15.6 10.6h4.2V6.4" />
      <path d="M4.8 13.8A7.6 7.6 0 0 0 18 16.6" />
      <path d="M8.4 13.4H4.2v4.2" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" opacity="0.55" />
    </>
  ),
  2.3
)

export const RotateCcw = createCuteIcon(
  'RotateCcw',
  () => (
    <>
      <path d="M4.6 11.4a7.8 7.8 0 1 0 2.3-5.2L4.6 8.4" />
      <path d="M4.5 4.2v4.4h4.4" />
      <circle cx="12.2" cy="12.2" r="1.6" fill="currentColor" stroke="none" opacity="0.45" />
    </>
  ),
  2.35
)
export const RotateCcwIcon = RotateCcw

export const Search = createCuteIcon('Search', () => (
  <>
    <circle cx="10.8" cy="10.8" r="6.6" fill="currentColor" fillOpacity="0.2" />
    <path d="M8.2 8.4a3.2 3.2 0 0 1 2.8-1.3" strokeWidth="1.8" opacity="0.7" />
    <path className="icon-detail" d="m15.9 15.9 4.4 4.4" strokeWidth="2.7" />
  </>
))

export const Copy = createCuteIcon('Copy', () => (
  <>
    <rect x="8.2" y="8.2" width="12" height="12" rx="3.4" fill="currentColor" fillOpacity="0.24" />
    <path d="M5.6 15.6h-.4A2.2 2.2 0 0 1 3 13.4V6.2A3.2 3.2 0 0 1 6.2 3h7.2a2.2 2.2 0 0 1 2.2 2.2v.4" />
  </>
))

export const Download = createCuteIcon(
  'Download',
  () => (
    <>
      <path d="M12 4.2v10.2" />
      <path d="m8.2 11 3.8 3.9 3.8-3.9" />
      <path
        d="M4.2 16.4v.8a3 3 0 0 0 3 3h9.6a3 3 0 0 0 3-3v-.8"
        fill="currentColor"
        fillOpacity="0.16"
      />
    </>
  ),
  2.35
)
export const DownloadIcon = Download

export const CloudDownload = createCuteIcon('CloudDownload', () => (
  <>
    <path
      d="M7.2 16.8H6.4a4.2 4.2 0 0 1-.4-8.35A5.5 5.5 0 0 1 16.7 8.2a4.3 4.3 0 0 1 .1 8.6"
      fill="currentColor"
      fillOpacity="0.2"
    />
    <path d="M12 12.2v7.4" />
    <path d="m9.2 16.9 2.8 2.9 2.8-2.9" />
  </>
))
export const CloudDownloadIcon = CloudDownload

export const CloudUpload = createCuteIcon('CloudUpload', () => (
  <>
    <path
      d="M7.2 16.8H6.4a4.2 4.2 0 0 1-.4-8.35A5.5 5.5 0 0 1 16.7 8.2a4.3 4.3 0 0 1 .1 8.6"
      fill="currentColor"
      fillOpacity="0.2"
    />
    <path d="M12 19.6v-7.4" />
    <path d="m9.2 14.9 2.8-2.9 2.8 2.9" />
  </>
))
export const CloudUploadIcon = CloudUpload

export const ExternalLink = createCuteIcon('ExternalLink', () => (
  <>
    <path
      d="M11 5.4H7.4a3.4 3.4 0 0 0-3.4 3.4v7.8A3.4 3.4 0 0 0 7.4 20h7.8a3.4 3.4 0 0 0 3.4-3.4V13"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path d="M13.5 10.5 19.8 4.2" />
    <path d="M14.4 4.2h5.4v5.4" />
  </>
))
export const ExternalLinkIcon = ExternalLink

export const Trash2 = createCuteIcon('Trash2', () => (
  <>
    <path d="M4.2 7.2h15.6" />
    <path d="M9.4 7.2V5.4a1.8 1.8 0 0 1 1.8-1.8h1.6a1.8 1.8 0 0 1 1.8 1.8v1.8" />
    <path
      d="M6.2 7.2h11.6l-.8 10.6a3 3 0 0 1-3 2.8h-4a3 3 0 0 1-3-2.8L6.2 7.2Z"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <path d="M10.2 11.4v5" />
    <path d="M13.8 11.4v5" />
  </>
))
export const Trash2Icon = Trash2

export const Eye = createCuteIcon('Eye', () => (
  <>
    <path
      d="M2.6 12C5 7.4 8.5 5.5 12 5.5c3.5 0 7 1.9 9.4 6.5-2.4 4.6-5.9 6.5-9.4 6.5-3.5 0-7-1.9-9.4-6.5Z"
      fill="currentColor"
      fillOpacity="0.2"
    />
    <circle cx="12" cy="12" r="3.1" fill="currentColor" stroke="none" />
  </>
))

export const Pencil = createCuteIcon('Pencil', () => (
  <>
    <path
      d="M15.4 4.4a2.4 2.4 0 0 1 3.4 0l.8.8a2.4 2.4 0 0 1 0 3.4L10 18.2a3.2 3.2 0 0 1-1.6.85l-3.6.75a.8.8 0 0 1-.95-.95l.75-3.6a3.2 3.2 0 0 1 .85-1.6L15.4 4.4Z"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <path d="m13.6 6.2 4.2 4.2" />
  </>
))

/* ============================================================
   ADMIN & CONTENT
   ============================================================ */

export const Settings = createCuteIcon('Settings', () => (
  <>
    <path
      d="M12 3 C13.29 3 13.85 5.33 15.35 6.2 C16.85 7.06 19.15 6.38 19.79 7.5 C20.44 8.62 18.7 10.27 18.7 12 C18.7 13.73 20.44 15.38 19.79 16.5 C19.15 17.62 16.85 16.94 15.35 17.8 C13.85 18.67 13.29 21 12 21 C10.71 21 10.15 18.67 8.65 17.8 C7.15 16.94 4.85 17.62 4.21 16.5 C3.56 15.38 5.3 13.73 5.3 12 C5.3 10.27 3.56 8.62 4.21 7.5 C4.85 6.38 7.15 7.06 8.65 6.2 C10.15 5.33 10.71 3 12 3Z"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <circle
      className="icon-detail"
      cx="12"
      cy="12"
      r="2.9"
      fill="currentColor"
      fillOpacity="0.85"
    />
  </>
))

export const ChartNoAxesColumn = createCuteIcon('ChartNoAxesColumn', () => (
  <>
    <rect
      x="3.4"
      y="11"
      width="4.4"
      height="9.4"
      rx="2.2"
      fill="currentColor"
      stroke="none"
      opacity="0.62"
    />
    <rect
      className="icon-detail"
      x="9.8"
      y="4.2"
      width="4.4"
      height="16.2"
      rx="2.2"
      fill="currentColor"
      stroke="none"
    />
    <rect
      x="16.2"
      y="8"
      width="4.4"
      height="12.4"
      rx="2.2"
      fill="currentColor"
      stroke="none"
      opacity="0.82"
    />
  </>
))

export const Layers = createCuteIcon('Layers', () => (
  <>
    <path
      d="M10.9 4.1 4.2 7.8a1.2 1.2 0 0 0 0 2.1l6.7 3.7a2.3 2.3 0 0 0 2.2 0l6.7-3.7a1.2 1.2 0 0 0 0-2.1l-6.7-3.7a2.3 2.3 0 0 0-2.2 0Z"
      fill="currentColor"
      fillOpacity="0.26"
    />
    <path d="m4.2 13.3 6.7 3.5a2.3 2.3 0 0 0 2.2 0l6.7-3.5" opacity="0.82" />
    <path d="m4.2 17.2 6.7 3.5a2.3 2.3 0 0 0 2.2 0l6.7-3.5" opacity="0.58" />
  </>
))

export const Boxes = createCuteIcon('Boxes', () => (
  <>
    <rect
      x="7.8"
      y="3.2"
      width="8.4"
      height="7.8"
      rx="2.5"
      fill="currentColor"
      fillOpacity="0.28"
    />
    <rect
      x="3.2"
      y="12.8"
      width="7.8"
      height="7.8"
      rx="2.5"
      fill="currentColor"
      fillOpacity="0.2"
    />
    <rect
      className="icon-detail"
      x="13"
      y="12.8"
      width="7.8"
      height="7.8"
      rx="2.5"
      fill="currentColor"
      fillOpacity="0.2"
    />
  </>
))

export const ListChecks = createCuteIcon(
  'ListChecks',
  () => (
    <>
      <path d="m3.8 7.5 1.8 1.8 3.2-3.4" />
      <rect
        x="11.2"
        y="6.1"
        width="9.2"
        height="2.8"
        rx="1.4"
        fill="currentColor"
        stroke="none"
        opacity="0.85"
      />
      <path d="m3.8 15.8 1.8 1.8 3.2-3.4" />
      <rect
        x="11.2"
        y="14.4"
        width="9.2"
        height="2.8"
        rx="1.4"
        fill="currentColor"
        stroke="none"
        opacity="0.65"
      />
    </>
  ),
  2.35
)

export const ClipboardList = createCuteIcon('ClipboardList', () => (
  <>
    <rect
      x="4.6"
      y="5.4"
      width="14.8"
      height="15.4"
      rx="3.8"
      fill="currentColor"
      fillOpacity="0.2"
    />
    <rect
      x="8.2"
      y="3.2"
      width="7.6"
      height="4.2"
      rx="2.1"
      fill="currentColor"
      fillOpacity="0.32"
    />
    <circle cx="8.8" cy="12" r="1.15" fill="currentColor" stroke="none" />
    <path d="M12 12h3.8" />
    <circle cx="8.8" cy="16" r="1.15" fill="currentColor" stroke="none" />
    <path d="M12 16h3.8" />
  </>
))

export const FileText = createCuteIcon('FileText', () => (
  <>
    <path
      d="M7.2 3.2h6.3c.7 0 1.4.28 1.9.78l3.1 3.1c.5.5.78 1.2.78 1.9v8.4a3.4 3.4 0 0 1-3.4 3.4H7.2a3.4 3.4 0 0 1-3.4-3.4V6.6a3.4 3.4 0 0 1 3.4-3.4Z"
      fill="currentColor"
      fillOpacity="0.2"
    />
    <path className="icon-detail" d="M13.8 3.5v3.2a1.8 1.8 0 0 0 1.8 1.8h3.2" />
    <path d="M8.2 12.6h7.6" />
    <path d="M8.2 16.2h5.2" />
  </>
))

export const QrCode = createCuteIcon('QrCode', () => (
  <>
    <rect
      x="3.5"
      y="3.5"
      width="6.8"
      height="6.8"
      rx="2.2"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <circle cx="6.9" cy="6.9" r="1.2" fill="currentColor" stroke="none" />
    <rect
      x="13.7"
      y="3.5"
      width="6.8"
      height="6.8"
      rx="2.2"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <circle cx="17.1" cy="6.9" r="1.2" fill="currentColor" stroke="none" />
    <rect
      x="3.5"
      y="13.7"
      width="6.8"
      height="6.8"
      rx="2.2"
      fill="currentColor"
      fillOpacity="0.22"
    />
    <circle cx="6.9" cy="17.1" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="15" cy="15" r="1.45" fill="currentColor" stroke="none" />
    <circle cx="19.1" cy="15" r="1.45" fill="currentColor" stroke="none" opacity="0.72" />
    <circle cx="15" cy="19.1" r="1.45" fill="currentColor" stroke="none" opacity="0.72" />
    <circle cx="19.1" cy="19.1" r="1.45" fill="currentColor" stroke="none" />
  </>
))

export const ImageUp = createCuteIcon('ImageUp', () => (
  <>
    <rect
      x="3.4"
      y="4.2"
      width="17.2"
      height="15.6"
      rx="4"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <circle className="icon-detail" cx="8.6" cy="9.2" r="1.5" fill="currentColor" stroke="none" />
    <path d="m4.5 17.6 4.2-4.1a2 2 0 0 1 2.8 0l2.1 2.1" />
    <path d="M16.4 16.8V11" />
    <path d="m14.2 13.1 2.2-2.3 2.2 2.3" />
  </>
))

// TraceMemo workspace glyphs
export const Messages = createCuteIcon('Messages', () => (
  <>
    <path
      className="icon-detail"
      d="M17 14.5h.6c2.5-.1 3.9-1.8 3.9-4.3V8c0-3-2.3-4.5-5.8-4.5H12c-2.8 0-4.6 1.2-5 3.5"
    />
    <path
      d="M2.5 13.6c0-4.4 2.7-6.5 7.4-6.5s7.5 2.3 7.5 6.4c0 4-3 6.2-7.3 6.2l-2.5-.3-3.9 1.3.9-3a5.4 5.4 0 0 1-2.1-4.1Z"
      fill="currentColor"
      fillOpacity=".2"
    />
    <path d="M7.4 13.5h.1m4.5 0h.1" strokeWidth="2.8" />
  </>
))
export const Sparkles = createCuteIcon('Sparkles', () => (
  <>
    <path
      d="M10 3.6c1.6 5.4 2.5 6.4 7.2 7.9-4.7 1.6-5.6 2.6-7.2 8-1.5-5.4-2.5-6.4-7.2-8C7.5 10 8.5 9 10 3.6Z"
      fill="currentColor"
      fillOpacity=".22"
    />
    <path className="icon-detail" d="M18.5 2.8v4m-2-2h4M19 16v4m-2-2h4" strokeWidth="2" />
  </>
))
export const Robot = createCuteIcon('Robot', () => (
  <>
    <rect x="3.5" y="6.8" width="17" height="13.5" rx="5" fill="currentColor" fillOpacity=".32" />
    <path d="M12 6.5V3m-3.4 9v1.4m6.8-1.4v1.4m-5.1 3q1.7 1 3.4 0M2 12v3m20-3v3" />
    <circle className="icon-detail" cx="12" cy="3" r="1.8" fill="currentColor" stroke="none" />
  </>
))
export const Bolt = createCuteIcon('Bolt', () => (
  <path
    d="M13.8 3c.5-.6 1.4-.2 1.2.6l-1.5 6.1h5c1 0 1.2.9.6 1.6L10 21c-.6.6-1.4.1-1.2-.6l1.6-6.1h-5c-.9 0-1.3-.8-.7-1.5Z"
    fill="var(--icon-detail)"
    fillOpacity=".68"
  />
))
export const Bell = createCuteIcon('Bell', () => (
  <>
    <path
      d="M5.4 10a6.6 6.6 0 0 1 13.2 0c0 4.1 2.3 4.5 2.1 6.1-.3 2.3-17.1 2.3-17.4 0-.2-1.6 2.1-2 2.1-6.1Z"
      fill="currentColor"
      fillOpacity=".22"
    />
    <path d="M10 20.5q2 1.7 4 0M12 2v1" />
  </>
))
export const Send = createCuteIcon('Send', () => (
  <>
    <path
      d="M3.6 9 19 3.3q2.6-.9 1.7 1.7L15 20.4c-.5 1.3-1.8 1.3-2.4 0L10 14l-6.4-2.6q-2.2-1.2 0-2.4Z"
      fill="currentColor"
      fillOpacity=".2"
    />
    <path d="m10 14 5-5" />
  </>
))
export const Home = createCuteIcon('Home', () => (
  <path
    d="M3.5 11q0-1.5 1.4-2.6l5.4-4.5q1.7-1.5 3.4 0l5.4 4.5q1.4 1.1 1.4 2.6v6q0 4-4 4H15v-5a3 3 0 0 0-6 0v5H7.5q-4 0-4-4Z"
    fill="currentColor"
    fillOpacity=".22"
  />
))
export const EyeOff = createCuteIcon('EyeOff', () => (
  <>
    <path d="M3 3l18 18M9 6q7-2.6 12.5 6l-2.3 3.1M5.4 8.4 2.5 12q5 9 13.1 5.6" />
    <path d="M9.3 10.3a3.1 3.1 0 0 0 4.4 4.4" />
  </>
))
export const Info = createCuteIcon('Info', () => (
  <>
    <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".16" />
    <path d="M12 7.7v.1M11 11.4h1v4.8h1" />
  </>
))
export const Minus = createCuteIcon('Minus', () => <path d="M5 12h14" />)
export const Compass = createCuteIcon('Compass', () => (
  <>
    <circle cx="12" cy="12" r="9.3" fill="currentColor" fillOpacity=".16" />
    <path d="m16 8-2.6 5.4L8 16l2.6-5.4Z" />
  </>
))
export const CloudOff = createCuteIcon('CloudOff', () => (
  <path d="M3 3l18 18M9 5.5A6 6 0 0 1 18 10a4 4 0 0 1 2.5 6.5M6 9a4.6 4.6 0 0 0 0 9h10" />
))
export const Database = createCuteIcon('Database', () => (
  <>
    <path d="M4 6v12c0 4.6 16 4.6 16 0V6" fill="currentColor" fillOpacity=".14" />
    <ellipse
      className="icon-detail"
      cx="12"
      cy="6"
      rx="8"
      ry="3.4"
      fill="currentColor"
      fillOpacity=".25"
    />
    <path d="M4 12c0 4.6 16 4.6 16 0" />
  </>
))

// Compact TraceMemo mark for the desktop title bar.
export const TraceMemoMark = createCuteIcon(
  'TraceMemo',
  () => (
    <>
      <rect
        x="4.75"
        y="4.75"
        width="14.5"
        height="14.5"
        rx="2"
        transform="rotate(45 12 12)"
        opacity=".55"
      />
      <rect x="5.5" y="5.5" width="13" height="13" rx="2" />
      <circle className="icon-detail" cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
      <circle cx="18.6" cy="5.4" r="1.7" fill="currentColor" stroke="none" />
    </>
  ),
  1.45
)

export const WindowMaximize = createCuteIcon(
  'WindowMaximize',
  () => (
    <rect fill="currentColor" fillOpacity=".12" x="3.5" y="3.5" width="17" height="17" rx="2.5" />
  ),
  1.65
)

export const WindowRestore = createCuteIcon(
  'WindowRestore',
  () => (
    <>
      <rect x="3" y="7" width="14" height="14" rx="2" />
      <path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2" />
    </>
  ),
  1.65
)
