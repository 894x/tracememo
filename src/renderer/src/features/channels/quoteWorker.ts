import type { PageData, PageResult } from './parsePage'
import { buildCollector, emptyCounts } from './quotes'
self.onmessage = ({ data }: MessageEvent<PageData>): void => {
  const { rule, resources, group, messages, previous } = data
  const counts = emptyCounts()
  const rows = buildCollector(rule, resources, undefined, (id) => previous.get(id))(
    group,
    messages,
    counts
  )
  self.postMessage({ rows, counts } satisfies PageResult)
}
