import { useEffect, useMemo, useRef, useState } from 'react'
import { MediaContextMenu } from './MediaContextMenu'
import { Copy, Download } from './ui/icons'
import { useMediaNotice } from './useMediaNotice'
import type { JSX, MouseEvent } from 'react'

interface VideoBubbleProps {
  md5?: string
  newMd5?: string
  rawMd5?: string
  sessionId?: string
  localId?: number
  serverId?: string
  createTime?: number
  byteLength?: number
  duration?: number
  width?: number
  height?: number
}

export function VideoBubble({
  md5,
  newMd5,
  rawMd5,
  sessionId,
  localId,
  serverId,
  createTime,
  byteLength,
  duration,
  width,
  height
}: VideoBubbleProps): React.ReactElement {
  const hashes = useMemo(
    () => [rawMd5, newMd5, md5].filter((value): value is string => Boolean(value)),
    [md5, newMd5, rawMd5]
  )
  const [media, setMedia] = useState<{ url?: string; poster?: string; error?: string }>({})
  const [downloadingVideo, setDownloadingVideo] = useState(false)
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null)
  const notify = useMediaNotice()
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    window.api
      .getVideo(hashes, { createTime, byteLength, duration, width, height })
      .then((result) => {
        if (!cancelled) {
          setMedia(result.success ? result : { poster: result.poster, error: result.error })
        }
      })
      .catch((error) => {
        if (!cancelled) setMedia({ error: error instanceof Error ? error.message : String(error) })
      })
    return () => {
      cancelled = true
    }
  }, [byteLength, createTime, duration, hashes, height, width])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.api?.onVideoDownloaded !== 'function') {
      return
    }
    const lowerHashes = new Set(hashes.map((value) => value.trim().toLowerCase()).filter(Boolean))
    return window.api.onVideoDownloaded((event) => {
      const msgMatched = Boolean(
        sessionId && localId && event.sessionId === sessionId && event.localId === localId
      )
      const hashMatched =
        lowerHashes.size > 0 &&
        event.hashes.some((hash) => lowerHashes.has(hash.trim().toLowerCase()))
      if (!msgMatched && !hashMatched) return
      if (mountedRef.current) {
        setMedia((prev) => ({
          url: event.url,
          poster: event.poster || prev.poster
        }))
      }
    })
  }, [hashes, localId, sessionId])

  const handleOpenContextMenu = (event: MouseEvent): void => {
    event.preventDefault()
    event.stopPropagation()
    setContextMenuPos({ x: event.clientX, y: event.clientY })
  }

  const handleDownloadVideo = async (event?: MouseEvent): Promise<void> => {
    event?.preventDefault()
    event?.stopPropagation()
    setContextMenuPos(null)
    if (downloadingVideo) return

    setDownloadingVideo(true)
    try {
      const result = await window.api.downloadVideo({
        sessionId,
        localId,
        serverId,
        createTime,
        md5,
        newMd5,
        rawMd5
      })
      if (!mountedRef.current) return
      if (!result.success || !result.url) {
        notify(result.error ? `视频下载失败：${result.error}` : '视频下载失败', 'destructive')
        return
      }
      setMedia({
        url: result.url,
        poster: result.poster || media.poster
      })
    } catch {
      if (!mountedRef.current) return
      notify('视频下载失败，请重试', 'destructive')
    } finally {
      if (mountedRef.current) setDownloadingVideo(false)
    }
  }

  const handleCopyMessageXml = async (event: MouseEvent): Promise<void> => {
    event.preventDefault()
    event.stopPropagation()
    setContextMenuPos(null)
    try {
      const result = await window.api.getImageMessageXml({
        sessionId,
        localId,
        serverId,
        createTime
      })
      if (!result.success || !result.xml) {
        notify(result.error ? `XML 获取失败：${result.error}` : 'XML 获取失败', 'destructive')
        return
      }
      await navigator.clipboard.writeText(result.xml)
      notify('视频消息 XML 已复制', 'success')
    } catch {
      notify('XML 复制失败，请重试', 'destructive')
    }
  }

  const renderContextMenu = (): JSX.Element | null => {
    if (!contextMenuPos) return null
    return (
      <MediaContextMenu
        label="视频右键菜单"
        position={contextMenuPos}
        onClose={() => setContextMenuPos(null)}
      >
        <button
          type="button"
          role="menuitem"
          disabled={downloadingVideo}
          onClick={(event) => void handleDownloadVideo(event)}
        >
          <Download size={16} />
          {downloadingVideo ? '正在下载视频...' : '下载视频'}
        </button>
        <button type="button" role="menuitem" onClick={(event) => void handleCopyMessageXml(event)}>
          <Copy size={16} />
          复制 XML
        </button>
      </MediaContextMenu>
    )
  }

  if (!media.url) {
    return (
      <>
        <div
          className="video-placeholder"
          onContextMenu={handleOpenContextMenu}
          title="右键可下载视频或复制 XML"
        >
          {downloadingVideo ? '正在从微信下载视频…' : media.error || '视频加载中…'}
        </div>
        {renderContextMenu()}
      </>
    )
  }

  return (
    <>
      <div className="video-message" onContextMenu={handleOpenContextMenu}>
        <video
          className="video-content"
          src={media.url}
          poster={media.poster}
          controls
          preload="metadata"
        />
        {downloadingVideo ? (
          <span className="video-duration">正在下载视频…</span>
        ) : duration ? (
          <span className="video-duration">{duration} 秒</span>
        ) : null}
      </div>
      {renderContextMenu()}
    </>
  )
}
