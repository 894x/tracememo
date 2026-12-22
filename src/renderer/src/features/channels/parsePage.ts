import type { Contact, Message } from '../../../../shared/types'
import { encodeMessageRef } from '../../../../shared/local-query-api'
import type { Resource } from './catalog'
import type { Listing, Rule, ScanCounts } from './quotes'
export interface PageResult {
  rows: Listing[]
  counts: ScanCounts
}

export interface PageData {
  rule: Rule
  resources: Resource[]
  group: Contact
  messages: Message[]
  previous: Map<string, Listing>
}
export function parseLargePage(
  rule: Rule,
  resources: Resource[],
  group: Contact,
  messages: Message[],
  listings: Map<string, Listing>,
  signal: AbortSignal
): Promise<PageResult> {
  return new Promise((resolve, reject) => {
    const previous = new Map<string, Listing>()
    for (const m of messages) {
      if (!m.id) continue
      const id = encodeMessageRef(group.md5, m.id)
      const old = listings.get(id)
      if (old) previous.set(id, old)
    }
    const worker = new Worker(new URL('./quoteWorker.ts', import.meta.url), { type: 'module' })
    const cancel = (): void => finish()
    const timeout = window.setTimeout(cancel, 30000)
    const finish = (result?: PageResult): void => {
      signal.removeEventListener('abort', cancel)
      window.clearTimeout(timeout)
      worker.terminate()
      if (result) resolve(result)
      else reject(new Error('解析线程不可用'))
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = (event: MessageEvent<PageResult>) => finish(event.data)
    worker.onerror = cancel
    worker.postMessage({ rule, resources, group, messages, previous } satisfies PageData)
  })
}
