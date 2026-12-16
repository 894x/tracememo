import { BrowserWindow } from 'electron'

interface MigrationPrompt {
  type: 'question' | 'info' | 'warning'
  message: string
  detail: string
}

function text(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

// The main React renderer is not started until the legacy data decision has completed.
function promptPage({ type, message, detail }: MigrationPrompt): string {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
:root{color-scheme:light dark;--surface:#fff;--ink:#1d263a;--secondary:#536175;--soft:#edf1f6;--accent:#3e618f;--on-accent:#fff;--warning:#96590d}
@media(prefers-color-scheme:dark){:root{--surface:#26272b;--ink:#e3e5e9;--secondary:#b2b7c1;--soft:#343639;--accent:#90b5e5;--on-accent:#1c212c;--warning:#e9b761}}
body{margin:0;color:var(--ink);background:var(--surface);font:13px/1.6 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
main{box-sizing:border-box;height:100vh;display:flex;flex-direction:column;gap:14px;padding:20px}
h1{margin:0;display:flex;align-items:center;gap:10px;font-size:16px;font-weight:600;-webkit-app-region:drag}
svg{color:var(--accent)}.warning svg{color:var(--warning)}
p{min-height:0;overflow:auto;scrollbar-color:color-mix(in srgb,var(--secondary) 48%,transparent) transparent;margin:0;white-space:pre-line;overflow-wrap:anywhere;color:var(--secondary)}
footer{display:flex;justify-content:flex-end;gap:8px;margin-top:auto}
button{height:32px;padding:0 14px;border:0;border-radius:9px;background:var(--soft);color:inherit;font:inherit;cursor:pointer}
button.primary{background:var(--accent);color:var(--on-accent)}
button:hover{filter:brightness(.93)}button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media(prefers-reduced-motion:no-preference){button{transition:filter .16s}}
</style></head><body><main class="${type}" role="alertdialog" aria-labelledby="heading" aria-describedby="detail">
<h1 id="heading"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">
<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".16"/><path d="M12 7.5v.1M11 11.5h1V16h1"/></svg>${text(message)}</h1>
<p id="detail">${text(detail)}</p>
<footer>${type === 'question' ? '<button id="dismiss">以后迁移</button><button class="primary" id="migrate">立即迁移</button>' : '<button id="dismiss" class="primary">好</button>'}</footer>
</main></body></html>`
}

export async function showMigrationPrompt(
  options: MigrationPrompt,
  parent?: BrowserWindow | null
): Promise<boolean> {
  const owner = parent && !parent.isDestroyed() ? parent : undefined
  const panel = new BrowserWindow({
    title: 'TraceMemo 数据迁移',
    width: 470,
    height: options.type === 'question' ? 294 : 210,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    parent: owner,
    modal: Boolean(owner),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false
    }
  })
  try {
    const contents = panel.webContents
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-navigate', (event) => event.preventDefault())
    const dismissed = new Promise<false>((resolve) => {
      panel.once('closed', () => resolve(false))
      contents.once('render-process-gone', () => resolve(false))
    })
    await panel.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(promptPage(options))}`)
    // No preload or IPC. Only trusted activation of the explicit migrate button grants consent.
    const choice = contents.executeJavaScript(`new Promise(resolve => {
      const dismiss = document.getElementById('dismiss')
      dismiss.focus()
      dismiss.onclick = () => resolve(false)
      document.addEventListener('keydown', event => { if (event.key === 'Escape') resolve(false) })
      const migrate = document.getElementById('migrate')
      if (migrate) migrate.onclick = event => resolve(event.isTrusted)
    })`)
    panel.show()
    return (await Promise.race([choice, dismissed])) === true && options.type === 'question'
  } catch {
    // Closing while the document loads or the renderer exits always defers migration.
    return false
  } finally {
    if (!panel.isDestroyed()) panel.destroy()
  }
}
