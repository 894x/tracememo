/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/explicit-function-return-type */
const { app, BrowserWindow, dialog } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { TM_TEST_HOME: home, TM_TEST_TARGET: target, TM_TEST_STEP: step } = process.env
if (!home || !target || !step || !fs.existsSync(path.join(home, 'fixture.html')))
  throw Error('Missing profile fixture')
app.setPath('appData', home)
app.setPath('userData', home)
app.setPath('sessionData', home)
app.disableHardwareAcceleration()
dialog.showErrorBox = (_, error) => console.error(error)
delete process.env.WXE_USER_DATA
delete process.env.TRACEMEMO_LEGACY_MIGRATION_HELPER
// Load the real startup path resolver before creating a session.
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true
    }
  })
  module._compile(outputText, filename)
}
const { profileStorage: store } = require('../../../src/main/app-data-bootstrap.ts')
if (!store || app.getPath('appData') !== home) throw Error('Expected isolated bootstrap')
const dbScript = async (seed) => {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('tracememo-channels:fixture', 2)
    req.onupgradeneeded = () => req.result.createObjectStore('settings')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  const result = await new Promise((resolve, reject) => {
    const tx = db.transaction('settings', seed ? 'readwrite' : 'readonly')
    const settings = tx.objectStore('settings')
    if (seed) {
      localStorage.setItem('tracememo.promotion.draft:fixture', '草稿')
      settings.put(['测试资源'], 'resources')
      settings.put(['test-only'], 'excludedRecipients')
    }
    const resources = settings.get('resources')
    const excluded = settings.get('excludedRecipients')
    tx.oncomplete = () =>
      resolve([
        resources.result,
        excluded.result,
        localStorage.getItem('tracememo.promotion.draft:fixture')
      ])
    tx.onabort = () => reject(tx.error)
  })
  db.close()
  return result
}
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({ show: false })
    await win.loadFile(path.join(home, 'fixture.html'))
    const result = await win.webContents.executeJavaScript(
      '(' + dbScript.toString() + ')(' + (step === 'seed') + ')'
    )
    win.webContents.session.flushStorageData()
    const summary = store.summary(false)
    if (step === 'seed') store.schedule(store.preview({ action: 'move' }, target, false, []).token)
    if (step === 'check')
      store.schedule(
        store.preview({ action: 'cleanup', id: summary.copies[0].id }, '', false, []).token
      )
    fs.writeFileSync(
      path.join(home, step + '.json'),
      JSON.stringify({
        result,
        root: store.root,
        session: app.getPath('sessionData'),
        error: summary.error,
        copies: summary.copies.length
      })
    )
    win.destroy()
    app.quit()
  })
  .catch((e) => {
    console.error(e)
    app.exit(1)
  })
