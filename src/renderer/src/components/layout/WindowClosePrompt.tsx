import { useEffect, useRef, useState, type ReactElement } from 'react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Checkbox
} from '../ui'
import { LogOut, Monitor, TraceMemoMark } from '../ui/icons'

export function WindowClosePrompt(): ReactElement {
  const controls = window.api.windowControls
  const [requestId, setRequestId] = useState<number | null>(null)
  const [remember, setRemember] = useState(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    return controls.onCloseRequested((id) => {
      setRequestId(id)
      setRemember(false)
      setFailed(false)
    })
  }, [controls])

  const respond = async (action: 'cancel' | 'tray' | 'quit'): Promise<void> => {
    if (pending || requestId === null) return
    setPending(true)
    try {
      const accepted = await controls.respondToClose(requestId, action, remember)
      if (accepted) setRequestId(null)
      else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <AlertDialog open={requestId !== null} onOpenChange={(open) => !open && void respond('cancel')}>
      <AlertDialogContent
        className="max-w-[420px] p-5"
        onOpenAutoFocus={() => {
          previousFocus.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (previousFocus.current?.isConnected)
            previousFocus.current.focus({ preventScroll: true })
          previousFocus.current = null
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <TraceMemoMark size={20} className="text-primary" />
            关闭 TraceMemo
          </AlertDialogTitle>
          <AlertDialogDescription>
            最小化到托盘后，应用会在后台继续运行。退出应用将停止后台任务。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <Checkbox
            checked={remember}
            disabled={pending}
            onCheckedChange={(value) => setRemember(value === true)}
          />
          记住我的选择，下次不再询问
        </label>
        {failed && (
          <p role="alert" className="text-xs text-destructive">
            无法完成操作，请重试或取消。
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>取消</AlertDialogCancel>
          <Button variant="secondary" disabled={pending} onClick={() => void respond('quit')}>
            <LogOut size={16} className="text-destructive" />
            退出应用
          </Button>
          <Button disabled={pending} onClick={() => void respond('tray')}>
            <Monitor size={16} />
            最小化到托盘
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
