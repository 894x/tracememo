import type { PageData } from './parsePage'
import { buildCollector } from './quotes'
self.onmessage = ({ data }: MessageEvent<PageData>): void => {
  const { rule, resources, group, messages, previous } = data
  self.postMessage(
    buildCollector(rule, resources, undefined, (id) => previous.get(id))(group, messages)
  )
}
