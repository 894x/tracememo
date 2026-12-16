// @ts-check
/* eslint-disable @typescript-eslint/explicit-function-return-type -- Native ESM shared with the Electron test process uses JSDoc types. */
// Both the packaged app and the isolated Electron fixture use this window contract.
export const nativeFrame = process.platform !== 'win32'
export const windowArguments = nativeFrame ? [] : ['--tracememo-window-controls']

/**
 * Set before app readiness so editors, virtualized panes and child windows all
 * use compositor overlays without changing their scroll containers.
 * @param {import('electron').CommandLine} commandLine
 * @returns {void}
 */
export function enableOverlayScrollbars(commandLine) {
  const current = commandLine.getSwitchValue('enable-features')
  const features = new Set(current.split(',').filter(Boolean))
  features.add('OverlayScrollbar')
  commandLine.appendSwitch('enable-features', [...features].join(','))
}

/**
 * @param {import('electron').BrowserWindow} window
 * @returns {void}
 */
export function attachWindowControls(window) {
  if (nativeFrame) return
  window.removeMenu()
  const contents = window.webContents

  // Scope handlers to this WebContents so closing/recreating the main window
  // never leaves listeners on ipcMain. Child frames cannot control the window.
  contents.ipc.handle('window:isMaximized', (event) => {
    return event.senderFrame === contents.mainFrame && window.isMaximized()
  })
  contents.ipc.on('window:minimize', (event) => {
    if (event.senderFrame === contents.mainFrame) window.minimize()
  })
  contents.ipc.on('window:toggleMaximize', (event) => {
    if (event.senderFrame !== contents.mainFrame) return
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
  })
  contents.ipc.on('window:close', (event) => {
    // The existing close handler owns the prompt, tray and quit preferences.
    if (event.senderFrame === contents.mainFrame) window.close()
  })

  /** @returns {void} */
  const notify = () => {
    if (!contents.isDestroyed()) contents.send('window:maximized', window.isMaximized())
  }
  window.on('maximize', notify)
  window.on('unmaximize', notify)
}

/**
 * Close requests can originate from the OS even when no custom title bar is present.
 * @param {import('electron').BrowserWindow} window
 * @param {{
 *   isQuitting: () => boolean,
 *   getAction: () => 'ask' | 'tray' | 'quit',
 *   remember: (action: 'tray' | 'quit') => boolean,
 *   minimizeToTray: () => void,
 *   quit: () => void
 * }} actions
 * @returns {void}
 */
export function attachWindowClosePrompt(window, actions) {
  const contents = window.webContents
  let sequence = 0
  /** @type {number | null} */
  let pending = null

  window.on('close', (event) => {
    if (actions.isQuitting()) return
    event.preventDefault()
    if (pending !== null) return
    const action = actions.getAction()
    if (action === 'quit') return actions.quit()
    if (action === 'tray') return actions.minimizeToTray()
    if (contents.isDestroyed()) return
    pending = ++sequence
    contents.send('window:closeRequested', pending)
  })

  // A close during startup or a reload can precede React's subscription.
  contents.ipc.on('window:closePromptReady', (event) => {
    if (event.senderFrame === contents.mainFrame && pending !== null) {
      contents.send('window:closeRequested', pending)
    }
  })
  contents.ipc.handle('window:respondToClose', (event, id, action, remember) => {
    if (event.senderFrame !== contents.mainFrame || pending === null || id !== pending) return false
    if (action !== 'cancel' && action !== 'tray' && action !== 'quit') return false
    if (typeof remember !== 'boolean' || actions.isQuitting()) return false
    if (action !== 'cancel' && remember && !actions.remember(action)) return false
    pending = null
    if (action === 'tray') actions.minimizeToTray()
    if (action === 'quit') actions.quit()
    return true
  })
}
