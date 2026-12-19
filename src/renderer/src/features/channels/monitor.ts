import { scanRange, type Rule } from './quotes'

// Unix seconds. A short overlap covers late commits and messages sharing a timestamp.
const overlap = 90

export function scanWindows(
  rule: Rule,
  end: number,
  checkpoint: number,
  hours?: number,
  reviewBefore?: number
): [number, number][] {
  if (!rule.continuous) {
    return [[hours ? end - hours * 3600 : (checkpoint || end) - overlap, end]]
  }
  const first = end - scanRange(rule).hours * 3600
  const since = checkpoint ? Math.min(checkpoint, end) - overlap : first
  const start = hours ? Math.min(first, since) : since
  const windows: [number, number][] = [[start, end]]
  if (reviewBefore !== undefined && start > first) {
    // Sweep older history in bounded slices instead of re-reading up to
    // thirty days of messages on every database notification.
    const upper = Math.min(reviewBefore, start - 1)
    if (upper >= first) windows.unshift([Math.max(first, upper - reviewSize(rule) + 1), upper])
  }
  return windows
}

export function reviewSize(rule: Rule): number {
  return Math.max(3600, scanRange(rule).hours * 60)
}
