import { test, expect, type Locator } from '@playwright/test'
import { launchTestApp } from './support/electron'
import type { OcrStatus, OcrChange, OcrInput } from '../../src/shared/ocr-provider'
test('系统、千问和多个自定义 OCR 服务的配置、测试、切换与删除', async () => {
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
      const state: OcrStatus = { active: 'system', profiles: [] }
      ipcMain.handle('ocr-provider:status', () => state)
      ipcMain.handle('ocr-provider:save', (_, change: OcrChange) => {
        if (change.action === 'save') {
          const { apiKey, ...p } = change.input
          if (!p.id) p.id = 'test-' + state.profiles.length
          state.profiles = state.profiles.filter((item) => item.id !== p.id)
          state.profiles.push({ ...p, hasKey: !!apiKey })
          if (change.activate) state.active = p.id
        } else if (change.action === 'select') state.active = change.id
        else if (change.action === 'delete') {
          state.profiles = state.profiles.filter((p) => p.id !== change.id)
          if (state.active === change.id) state.active = 'system'
        }
        return state
      })
      ipcMain.handle('ocr-provider:preview', (_, input: OcrInput, image: string) =>
        image.startsWith('data:image/png')
          ? { text: '测试群 (123)', lineCount: input.model === 'plain' ? 0 : 1, durationMs: 10 }
          : { error: 'invalid' }
      )
    })
    const card = page.getByRole('region', { name: 'OCR 供应商' })
    await page.setViewportSize({ width: 1280, height: 1000 })
    await settings()
    await button('配置千问 OCR').click()
    await expect(button('测试识别')).toBeDisabled()
    await page.getByLabel('百炼 API Key').fill('fixture')
    await button('测试识别').click()
    await expect(page.getByText('测试群 (123)', { exact: true })).toBeVisible()
    await button('保存并启用').click()
    await button('确认启用').click()
    await expect(card.getByText('千问 OCR 已启用')).toBeVisible()
    await page.reload()
    await page.setViewportSize({ width: 1280, height: 1000 })
    await settings()
    await button('配置千问 OCR').click()
    await expect(page.getByLabel('百炼 API Key')).toHaveValue('')
    await expect(button('保存修改')).toBeEnabled()
    await card.getByRole('button', { name: '取消' }).click()
    await button('添加自定义服务').click()
    await card.getByLabel('服务名称').fill('本机 Paddle')
    await card.getByLabel('接口地址').fill('http://127.0.0.1:8080/ocr')
    await button('仅保存').click()
    await expect(card.getByText('微信本地自动发送 · 千问 OCR')).toBeVisible()
    await button('添加自定义服务').click()
    await card.getByLabel('服务名称').fill('内网识别')
    await card.getByLabel('接口地址').fill('https://example.invalid/ocr')
    await card.getByLabel('接口协议').click()
    await page.getByRole('option', { name: '通用 HTTP JSON' }).click()
    await card.getByLabel('鉴权方式').click()
    await page.getByRole('option', { name: 'Bearer Token' }).click()
    await expect(button('测试识别')).toBeDisabled()
    await card.getByLabel('API Key', { exact: true }).fill('fixture')
    await card.getByLabel('模型名称', { exact: true }).fill('plain')
    await button('测试识别').click()
    await expect(card.getByText(/缺少文字坐标/)).toBeVisible()
    await expect(button('保存并启用')).toBeDisabled()
    await card.getByLabel('模型名称', { exact: true }).fill('text-boxes')
    await button('测试识别').click()
    await expect(card.getByText(/1 行坐标/)).toBeVisible()
    await card.screenshot({ path: 'artifacts/custom-ocr-editor.png', animations: 'disabled' })
    await button('保存并启用').click()
    await button('确认启用').click()
    await expect(card.getByText('内网识别 已启用')).toBeVisible()
    await card.screenshot({ path: 'artifacts/custom-ocr-list.png', animations: 'disabled' })
    await button('配置内网识别').click()
    await card.getByLabel('接口地址').fill('https://other.invalid/ocr')
    await expect(button('测试识别')).toBeDisabled()
    await button('删除配置').click()
    await button('确认删除').click()
    await expect(button('本地文字识别')).toBeVisible()
    await button('启用本机 Paddle').click()
    await button('确认启用').click()
    await expect(button('本地文字识别')).toHaveCount(0)
    await button('启用系统 OCR').click()
    await expect(button('本地文字识别')).toBeVisible()
  } finally {
    await f.close()
  }
})
