import { test, expect, type Locator } from '@playwright/test'
import { launchTestApp } from './support/electron'
test('千问 OCR 使用专属配置，确认启用并重载，停用后恢复本地识别', async () => {
  const f = await launchTestApp()
  const { app, page } = f
  const button = (name: string): Locator => page.getByRole('button', { name, exact: true })
  const settings = async (): Promise<void> => {
    await page
      .getByRole('navigation', { name: '一级导航' })
      .getByRole('button', { name: '设置' })
      .click()
    await button('AI 模型').click()
  }
  try {
    await app.evaluate(({ ipcMain }) => {
      let saved = {
        enabled: false,
        workspace: '',
        region: 'cn-beijing',
        model: 'qwen3.5-ocr',
        hasKey: false
      }
      ipcMain.handle('qwen-ocr:status', () => saved)
      ipcMain.handle('qwen-ocr:save', (_, value) => {
        saved = { ...saved, enabled: value.enabled, hasKey: true }
        return saved
      })
      ipcMain.handle('qwen-ocr:preview', (_, input, image) =>
        image.startsWith('data:image/png') && input.model === 'qwen3.5-ocr'
          ? { text: '测试群 (123)', lineCount: 1, durationMs: 10 }
          : { error: 'invalid' }
      )
    })
    await settings()
    await button('配置千问 OCR').click()
    await expect(button('测试千问 OCR')).toBeDisabled()
    await page.getByLabel('百炼 API Key').fill('fixture')
    await button('测试千问 OCR').click()
    await expect(page.getByText('测试群 (123)', { exact: true })).toBeVisible()
    await page.getByRole('switch', { name: '启用千问 OCR' }).click()
    await button('保存 OCR 配置').click()
    await button('确认启用').click()
    await expect(page.getByText('千问 OCR 已启用')).toBeVisible()
    await page.reload()
    await settings()
    await button('配置千问 OCR').click()
    await expect(page.getByLabel('百炼 API Key')).toHaveValue('')
    await expect(page.getByRole('switch', { name: '启用千问 OCR' })).toBeChecked()
    await expect(button('本地文字识别')).toHaveCount(0)
    await page
      .getByRole('region', { name: 'OCR 供应商' })
      .screenshot({ path: 'artifacts/qwen-settings.png', animations: 'disabled' })
    await page.getByRole('switch', { name: '启用千问 OCR' }).click()
    await button('保存 OCR 配置').click()
    await expect(button('本地文字识别')).toBeVisible()
  } finally {
    await f.close()
  }
})
