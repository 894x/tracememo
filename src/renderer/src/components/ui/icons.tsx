import type { ReactElement, ReactNode, SVGProps } from 'react'
import { cn } from '../../lib/cn'

export interface CuteIconProps extends SVGProps<SVGSVGElement> {
  size?: number | string
  strokeWidth?: number | string
}

function createIcon(
  name: string,
  render: (strokeWidth: number | string) => ReactNode,
  defaultStrokeWidth = 1.8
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

function lineIcon(
  name: string,
  path: string,
  strokeWidth = 1.8
): (props: CuteIconProps) => ReactElement {
  return createIcon(name, () => <path d={path} />, strokeWidth)
}

export const Sun = lineIcon(
  'Sun',
  'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5'
)
export const Moon = lineIcon('Moon', 'M20.5 14A9 9 0 1 1 10 3.5 7.5 7.5 0 0 0 20.5 14Z')
export const Monitor = lineIcon(
  'Monitor',
  'M4 4h16q1.5 0 1.5 1.5v10Q21.5 17 20 17H4q-1.5 0-1.5-1.5v-10Q2.5 4 4 4ZM12 17v3.5m-4 0h8'
)
export const BookOpen = lineIcon(
  'BookOpen',
  'M12 6Q8 3 2.5 4.5v14Q8 17 12 20q4-3 9.5-1.5v-14Q16 3 12 6v14'
)
export const Fingerprint = lineIcon(
  'Fingerprint',
  'M3 9a9.5 9.5 0 0 1 18 0M3 13v3m3 3c1-2 1-4 1-7a5 5 0 0 1 10 0c0 3-.5 7-1.5 9M10 21c1.5-3 2-6 2-9m9 1-.6 4'
)
export const Clock = lineIcon('Clock', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6.5V12l3.5 2')
export const Clock3 = lineIcon('Clock3', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6.5V12h5')
export const Headset = lineIcon(
  'Headset',
  'M3 13v-1a9 9 0 1 1 18 0v5q0 4-4 4h-4M3 12h4v6H5q-2 0-2-2Zm18 0h-4v6h3'
)
export const Link2 = lineIcon('Link2', 'M9 7H7a5 5 0 0 0 0 10h2m6 0h2a5 5 0 0 0 0-10h-2M8 12h8')
export const Ellipsis = lineIcon('Ellipsis', 'M5 12h.25M12 12h.25M19 12h.25', 3)
export const Menu = lineIcon('Menu', 'M3 6h18M3 12h18M3 18h18')
export const LogOut = lineIcon(
  'LogOut',
  'M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M10 12h11l-4-4m4 4-4 4'
)
export const KeyRound = lineIcon(
  'KeyRound',
  'M10 10a5.5 5.5 0 1 1 4 4l-2 2H9v3H6v2H3v-4ZM16.5 7.5h.1'
)
export const LockKeyhole = lineIcon('LockKeyhole', 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3')
export const ShieldCheck = lineIcon(
  'ShieldCheck',
  'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8.5 11.5 11 14l4.5-5'
)
export const UserRound = lineIcon(
  'UserRound',
  'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1'
)
export const Users = lineIcon(
  'Users',
  'M13 7.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1m0-16a4 4 0 0 1 0 7m2 3q4 1 4 6'
)
export const Ticket = lineIcon(
  'Ticket',
  'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4ZM15 5v2m0 4v2m0 4v2'
)
export const Tickets = lineIcon(
  'Tickets',
  'M6 4h15v12M3 8h14v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4ZM12 8v12'
)
export const WalletCards = lineIcon(
  'WalletCards',
  'M19 8V4H5a2 2 0 0 0 0 4h16v12H5a2 2 0 0 1-2-2V6m18 6h-5a2 2 0 0 0 0 4h5'
)
export const CalendarDays = lineIcon(
  'CalendarDays',
  'M4 5h16v16H4ZM4 10h16M8 3v4m8-4v4M8 14h.2m3.8 0h.2m3.8 0h.2M8 17.5h.2m3.8 0h.2'
)
export const CalendarRange = lineIcon(
  'CalendarRange',
  'M4 5h16v16H4ZM4 10h16M8 3v4m8-4v4M7 15.5h10'
)
export const LayoutDashboard = lineIcon(
  'LayoutDashboard',
  'M3 3h7v10H3zm11 0h7v6h-7zM3 17h7v4H3zm11-4h7v8h-7z'
)
export const Gauge = lineIcon('Gauge', 'M4 19a10 10 0 1 1 16 0ZM12 14l5-6')
export const CheckSquare = lineIcon('CheckSquare', 'M20 12v8H4V4h11M8 11l4 4 9-10')
export const SlidersHorizontal = lineIcon(
  'SlidersHorizontal',
  'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m-7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0'
)
export const Cpu = lineIcon(
  'Cpu',
  'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3'
)
export const CheckCircle2 = lineIcon(
  'CheckCircle2',
  'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6'
)
export const XCircle = lineIcon('XCircle', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9l6 6m0-6-6 6')
export const AlertTriangle = lineIcon('AlertTriangle', 'M12 3 2 20h20ZM12 9v4m0 3.5v.2')
export const StopCircle = lineIcon('StopCircle', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9h6v6H9Z')
export const CirclePlay = lineIcon(
  'CirclePlay',
  'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 8l6 4-6 4Z'
)
export const Loader2 = lineIcon('Loader2', 'M21 12a9 9 0 1 1-9-9')
export const Activity = lineIcon('Activity', 'M2 12h5l3-9 4 18 3-9h5')
export const Terminal = lineIcon(
  'Terminal',
  'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1ZM7 9l3 3-3 3m6 0h4'
)
export const Check = lineIcon('Check', 'M4 12l5 5 11-11')
export const X = lineIcon('X', 'M6 6l12 12M18 6 6 18')
export const Plus = lineIcon('Plus', 'M5 12h14M12 5v14')
export const ArrowLeft = lineIcon('ArrowLeft', 'M20 12H4m7-7-7 7 7 7')
export const ArrowRight = lineIcon('ArrowRight', 'M4 12h16m-7-7 7 7-7 7')
export const ArrowUpRight = lineIcon('ArrowUpRight', 'M5 19 19 5M6 5h13v13')
export const ChevronDown = lineIcon('ChevronDown', 'M6 9l6 6 6-6')
export const ChevronUp = lineIcon('ChevronUp', 'M6 15l6-6 6 6')
export const ChevronLeft = lineIcon('ChevronLeft', 'M15 6l-6 6 6 6')
export const ChevronRight = lineIcon('ChevronRight', 'M9 6l6 6-6 6')
export const RefreshCw = lineIcon(
  'RefreshCw',
  'M21 4v6h-6m6 0a9 9 0 0 0-16-4M3 20v-6h6m-6 0a9 9 0 0 0 16 4'
)
export const RotateCcw = lineIcon('RotateCcw', 'M3 4v6h6m-6 0a9 9 0 1 1 2 8')
export const Search = lineIcon('Search', 'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5')
export const Copy = lineIcon('Copy', 'M9 8h11v13H9q-1 0-1-1V9q0-1 1-1ZM4 16V3h11')
export const Download = lineIcon('Download', 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')
export const CloudDownload = lineIcon(
  'CloudDownload',
  'M6 17a5 5 0 0 1 0-10 6.5 6.5 0 0 1 12.5 2 4 4 0 0 1 0 8M12 11v10m-4-4 4 4 4-4'
)
export const CloudUpload = lineIcon(
  'CloudUpload',
  'M6 17a5 5 0 0 1 0-10 6.5 6.5 0 0 1 12.5 2 4 4 0 0 1 0 8M12 21V11m-4 4 4-4 4 4'
)
export const ExternalLink = lineIcon('ExternalLink', 'M13 3h8v8m0-8L10 14M9 5H4v15h15v-5')
export const Trash2 = lineIcon('Trash2', 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7')
export const Eye = lineIcon('Eye', 'M2 12q10-15 20 0-10 15-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0')
export const Pencil = lineIcon('Pencil', 'M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4')
export const Settings = lineIcon(
  'Settings',
  'M9.5 3h5l.6 2.6 2.2 1.3 2.5-.8 2.3 4-2 1.9v2l1.4 1.5-2.3 4-2.6-.8-2 1.1-.6 2.2h-4l-.6-2.2-2-1.1-2.6.8-2.3-4L4 14v-2l-2-1.9 2.3-4 2.5.8L9 5.6ZM15.5 12.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0'
)
export const ChartNoAxesColumn = lineIcon('ChartNoAxesColumn', 'M4 20h17M6 16v-5m6 5V4m6 12V8')
export const Layers = lineIcon('Layers', 'M12 3 2 8l10 5 10-5ZM2 12l10 5 10-5M2 16l10 5 10-5')
export const Boxes = lineIcon('Boxes', 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zm14 0v7m-3.5-3.5h7')
export const ListChecks = lineIcon('ListChecks', 'M3 6l2 2 4-4m3 2h9M3 13l2 2 4-4m3 2h9M3 19h18')
export const ClipboardList = lineIcon('ClipboardList', 'M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6m-6 4h6')
export const FileText = lineIcon('FileText', 'M5 3h9l5 5v13H5ZM14 3v6h5M9 13h6m-6 4h6')
export const QrCode = lineIcon(
  'QrCode',
  'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM14 14h3v3h4m-7 0v4h3m4 0h-.2m-8-18v6'
)
export const ImageUp = lineIcon(
  'ImageUp',
  'M19 16v5H3V5h10M3 18l6-6 4 4 2-2m4-2V3m-3.5 3.5L19 3l3.5 3.5M8 9h.2'
)
export const Messages = lineIcon(
  'Messages',
  'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2ZM7 9h10M7 13h6'
)
export const Sparkles = lineIcon('Sparkles', 'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6')
export const Robot = lineIcon(
  'Robot',
  'M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2ZM12 7V3h-2m-2 9v3m8-3v3'
)
export const Bolt = lineIcon('Bolt', 'M13 2 4 14h7v8l9-12h-7Z')
export const Bell = lineIcon('Bell', 'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5ZM10 20q2 2 4 0M12 2v1')
export const Send = lineIcon('Send', 'M2.5 10 21 3l-7 18-3-8ZM11 13 21 3')
export const Home = lineIcon('Home', 'M3 10 12 3l9 7v11h-6v-7H9v7H3z')
export const EyeOff = lineIcon(
  'EyeOff',
  'M3 3l18 18M10 5q7-1 12 7l-3 4M6 7l-4 5q6 10 14 6M9 10a3 3 0 0 0 4 4'
)
export const Info = lineIcon('Info', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v6m0-10v.2')
export const Minus = lineIcon('Minus', 'M5 12h14')
export const Compass = lineIcon(
  'Compass',
  'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 8l-2 6-6 2 2-6Z'
)
export const CloudOff = lineIcon(
  'CloudOff',
  'M3 3l18 18M9 5a6 6 0 0 1 9 5 4 4 0 0 1 2 7M5 9a5 5 0 0 0 1 10h10'
)
export const Database = lineIcon(
  'Database',
  'M20 6a8 3 0 1 1-16 0 8 3 0 1 1 16 0ZM4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0'
)
export const WindowMaximize = lineIcon('WindowMaximize', 'M4 4h16v16H4Z')
export const WindowRestore = lineIcon('WindowRestore', 'M3 7h14v14H3ZM7 7V3h14v14h-4')

export const SunIcon = Sun
export const MoonIcon = Moon
export const MonitorIcon = Monitor
export const FingerprintIcon = Fingerprint
export const BookOpenIcon = BookOpen
export const Clock3Icon = Clock3
export const KeyRoundIcon = KeyRound
export const ShieldCheckIcon = ShieldCheck
export const GaugeIcon = Gauge
export const CheckSquareIcon = CheckSquare
export const SlidersHorizontalIcon = SlidersHorizontal
export const CpuIcon = Cpu
export const CheckCircle2Icon = CheckCircle2
export const XCircleIcon = XCircle
export const AlertTriangleIcon = AlertTriangle
export const StopCircleIcon = StopCircle
export const Loader2Icon = Loader2
export const ActivityIcon = Activity
export const TerminalIcon = Terminal
export const CheckIcon = Check
export const XIcon = X
export const PlusIcon = Plus
export const ArrowLeftIcon = ArrowLeft
export const ArrowRightIcon = ArrowRight
export const ArrowUpRightIcon = ArrowUpRight
export const ChevronDownIcon = ChevronDown
export const ChevronUpIcon = ChevronUp
export const ChevronLeftIcon = ChevronLeft
export const ChevronRightIcon = ChevronRight
export const RotateCcwIcon = RotateCcw
export const DownloadIcon = Download
export const CloudDownloadIcon = CloudDownload
export const CloudUploadIcon = CloudUpload
export const ExternalLinkIcon = ExternalLink
export const Trash2Icon = Trash2

export const GitHubIcon = createIcon('GitHub', () => (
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

// Compact TraceMemo mark for the desktop title bar.
export const TraceMemoMark = createIcon(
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
