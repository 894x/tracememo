import { useEffect, useState, type ReactElement, type ReactNode } from 'react'
import { IconButton } from '../ui'
import { Minus, TraceMemoMark, WindowMaximize, WindowRestore, X } from '../ui/icons'

function WindowControls(): ReactElement | null {
  const controls = window.api?.windowControls
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    if (!controls?.enabled) return
    // A native double-click or snap can change state while the initial read is pending.
    let initial = true
    const unsubscribe = controls.onMaximizedChange((value) => {
      initial = false
      setMaximized(value)
    })
    void controls.isMaximized().then((value) => {
      if (initial) setMaximized(value)
    })
    return () => {
      initial = false
      unsubscribe()
    }
  }, [controls])

  if (!controls?.enabled) return null
  return (
    <div role="group" aria-label="窗口控制" className="app-window-controls">
      <IconButton label="最小化" onClick={() => controls.minimize()}>
        <Minus />
      </IconButton>
      <IconButton label={maximized ? '还原' : '最大化'} onClick={() => controls.toggleMaximize()}>
        {maximized ? <WindowRestore /> : <WindowMaximize />}
      </IconButton>
      <IconButton className="app-window-close" label="关闭窗口" onClick={() => controls.close()}>
        <X />
      </IconButton>
    </div>
  )
}

export function DesktopHeader({ children }: { children?: ReactNode }): ReactElement {
  return (
    <header className="app-desktop-header">
      <div className="app-brand" aria-label="TraceMemo（迹忆）">
        <span className="app-brand-mark">
          <TraceMemoMark size={20} />
        </span>
        <strong>TraceMemo</strong>
      </div>
      {children ?? <div className="app-header-spacer" aria-hidden />}
      <WindowControls />
    </header>
  )
}
