import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { VideoBubble } from '../../src/renderer/src/components/VideoBubble'
import { renderWithFeedback } from './support/renderWithFeedback'

describe('VideoBubble feedback', () => {
  it('dismisses the media menu and surfaces a download failure in the app', async () => {
    const downloadVideo = vi.fn().mockResolvedValue({ success: false, error: '文件已过期' })
    window.api = {
      getVideo: vi.fn().mockResolvedValue({ success: false, error: '视频未缓存' }),
      downloadVideo
    } as unknown as typeof window.api
    renderWithFeedback(<VideoBubble sessionId="fixture" localId={7} />)
    fireEvent.contextMenu(await screen.findByText('视频未缓存'))
    const action = screen.getByRole('menuitem', { name: '下载视频' })
    expect(action.querySelector('[data-cute-icon="Download"]')).toBeInTheDocument()
    await userEvent.click(action)
    expect(downloadVideo).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(await screen.findByText('视频下载失败：文件已过期')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: '关闭通知' }))
    expect(screen.queryByText('视频下载失败：文件已过期')).not.toBeInTheDocument()
  })
})
