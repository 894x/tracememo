import { describe, expect, it, vi } from 'vitest'
import {
  groupTitleText,
  hasSearchSelection,
  readSelectedText,
  titleBoundary
} from '../../src/main/services/wechat-desktop-window'

vi.mock('electron', () => ({}))
vi.mock('../../src/main/services/system-ocr-service', () => ({}))
vi.mock('node:timers/promises', () => ({ setTimeout: async () => undefined }))

function frame(
  scale: number,
  left = 0,
  width = 0,
  top = 48,
  height = 16
): {
  data: Buffer
  width: number
  height: number
} {
  const stride = 320 * scale
  const data = Buffer.alloc(stride * 80 * scale * 4, 245)
  for (let y = top * scale; y < (top + height) * scale; y++) {
    data.fill(110, 4 * (stride * y + left * scale), 4 * (stride * y + (left + width) * scale))
  }
  return { data, width: stride, height: 80 * scale }
}

describe('微信搜索框回读', () => {
  it('only discards a trailing OCR zero for a separate toolbar-sized icon after the count', () => {
    const text = '示例测试群（6）0'
    for (const scale of [1, 2, 2.5]) {
      const check = (gap: number, size: number, label = text): string => {
        const icon = frame(scale, 160 + gap, size)
        for (let y = 48 * scale; y < 64 * scale; y++)
          icon.data.fill(20, (y * icon.width + 16 * scale) * 4, (y * icon.width + 160 * scale) * 4)
        return groupTitleText(
          label,
          {
            x: 16 / 320,
            y: 48 / 80,
            width: (144 + gap + size) / 320,
            height: 16 / 80
          },
          icon
        )
      }
      expect(check(8, 18)).toBe('示例测试群（6）')
      expect(check(8, 8)).toBe(text)
      expect(check(2, 18)).toBe(text)
      expect(check(8, 18, '示例测试群（60）')).toBe('示例测试群（60）')
      expect(check(8, 18, '示例测试群（6）1')).toBe('示例测试群（6）1')
    }
  })
  it('locates a movable chat divider and ignores the edge of the search box', () => {
    for (const scale of [1, 1.25, 1.5, 2]) {
      const image = frame(scale, 80, 135, 40, 28)
      for (let y = 32 * scale; y < image.height; y++) {
        image.data.fill(222, (y * image.width + 260 * scale) * 4, (y + 1) * image.width * 4)
      }
      expect(titleBoundary(image)).toBe(260 * scale)
    }
    expect(titleBoundary(frame(1))).toBeUndefined()
  })
  it('accepts a newly highlighted query at different DPI settings', () => {
    for (const scale of [1, 1.25, 1.5, 2]) {
      expect(hasSearchSelection(frame(scale), frame(scale, 98, 108))).toBe(true)
    }
  })
  it('rejects a blinking cursor, a redraw, a resize and changes outside the search field', () => {
    const before = frame(1)
    for (const after of [
      before,
      frame(1, 99, 2),
      frame(1, 0, 320, 0, 80),
      frame(2, 98, 108),
      frame(1, 230, 70),
      frame(1, 95, 30, 0, 10)
    ])
      expect(hasSearchSelection(before, after)).toBe(false)
  })
  it('waits for delayed clipboard data without repeating Ctrl+C', async () => {
    const read = vi.fn().mockReturnValueOnce('').mockReturnValueOnce('').mockReturnValue('目标群')
    expect(await readSelectedText(read)).toBe('目标群')
    expect(read).toHaveBeenCalledTimes(3)
  })
  it('stops waiting on lost focus and bounds empty clipboard retries', async () => {
    const read = vi.fn(() => '')
    expect(await readSelectedText(read)).toBe('')
    expect(read.mock.calls.length).toBeLessThan(30)
    await expect(
      readSelectedText(() => {
        throw new Error('失去焦点')
      })
    ).rejects.toThrow('失去焦点')
  })
})
