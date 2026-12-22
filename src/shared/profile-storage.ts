export type ProfileAction = 'move' | 'default' | 'backup' | 'restore' | 'cleanup'
export interface ProfileRequest {
  action: ProfileAction
  id?: string
}
export interface ProfilePreview {
  token: string
  action: ProfileAction
  source: string
  target: string
  bytes: number
  freeBytes: number
}
export interface ProfileCopy {
  id: string
  root: string
  kind: 'previous' | 'backup' | 'upgrade'
  bytes: number
  created: number
  version: string
}
export interface ProfileSummary {
  root: string
  custom: boolean
  disabled?: string
  bytes: number
  models: number
  browser: number
  backups: number
  copies: ProfileCopy[]
  notice?: string
  error?: string
}
