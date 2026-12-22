import { useState } from 'react'
import {
  defaultPromotionMode,
  emptyChoice,
  type PromotionMode,
  type AudienceChoice,
  type PromotionTask
} from './promotions'
export type References = PromotionTask['sources']
interface Draft {
  text: string
  choice: AudienceChoice
  mode: PromotionMode
  sources?: References
}
export const blank = (): Draft => ({ text: '', choice: emptyChoice, mode: defaultPromotionMode() })
function loadDraft(key: string): Draft {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null')
    const ids = (val: unknown): boolean =>
      Array.isArray(val) && val.every((v) => typeof v === 'string')
    if (
      data &&
      typeof data.text === 'string' &&
      ['assisted', 'external'].includes(data.mode) &&
      ids(data.choice?.groups) &&
      ids(data.choice?.excluded) &&
      ids(data.choice?.extra) &&
      (!data.sources ||
        (Array.isArray(data.sources) &&
          data.sources.every(
            (r: { id: string; version: string }) =>
              r && typeof r.id === 'string' && typeof r.version === 'string'
          )))
    )
      return data
  } catch {
    /* Leave an unreadable draft out of the send flow. */
  }
  return blank()
}
export interface CampaignState {
  draft: Draft
  update: (next: Draft) => void
  saved: boolean
  tab: string
  show: (value: string) => void
  batchId: string
  select: (id: string) => void
  importQuote: (text: string, targets: string[], mode: PromotionMode, sources: References) => void
}
export function usePromotionDraft(account: string): CampaignState {
  const key = 'tracememo.promotion.draft:' + account
  const [draft, set] = useState(() => loadDraft(key))
  const [saved, mark] = useState(true)
  const [tab, show] = useState('新建推广')
  const [batchId, select] = useState('')
  const update = (next: Draft): void => {
    set(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      mark(true)
    } catch {
      mark(false)
    }
  }
  const importQuote = (
    text: string,
    targets: string[],
    mode: PromotionMode,
    sources: References
  ): void => {
    update({
      text,
      mode,
      sources,
      choice: targets.length ? { ...emptyChoice, extra: targets } : draft.choice
    })
    show('新建推广')
  }
  return { draft, update, saved, tab, show, batchId, select, importQuote }
}
