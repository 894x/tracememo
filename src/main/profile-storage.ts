import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { IndexLease } from './index-storage/index-lease'
import { isSamePath } from './index-storage/index-storage-paths'
import {
  digest,
  directory,
  inventory,
  overlap,
  profileMarker,
  verifiedCopy,
  verifyDestination
} from './profile-files'
import type {
  ProfileCopy,
  ProfileRequest,
  ProfilePreview,
  ProfileSummary
} from '../shared/profile-storage'

interface Archive extends ProfileCopy {
  digest: string
  external: boolean
  marker: string
}
interface Plan extends ProfilePreview {
  id?: string
  external: boolean
  protectedPaths: string[]
}
interface State {
  schema: 1
  root: string
  marker: string
  version?: string
  copies: Archive[]
  pending?: Plan
  notice?: string
  error?: string
}
const message = (e: unknown): string =>
  e instanceof Error ? e.message : '操作未完成，请检查磁盘和目录权限'
function identity(root: string): string {
  const file = path.join(root, profileMarker)
  if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile())
    throw new Error('缺少应用数据目录标记，请检查磁盘 ' + root)
  return fs.readFileSync(file, 'utf8').trim()
}
function requireIdentity(root: string, marker: string): void {
  directory(root)
  if (!marker || identity(root) !== marker)
    throw new Error('应用数据目录身份不一致，请重新连接原磁盘 ' + root)
}
function unique(root: string): string {
  return fs.lstatSync(root, { throwIfNoEntry: false })
    ? root + '-' + randomUUID().slice(0, 8)
    : root
}
export class ProfileStorage {
  private readonly statePath: string
  private readonly guard: IndexLease
  private state: State
  private draft?: Plan
  constructor(
    private readonly home: string,
    private readonly version: string,
    private readonly packaged: boolean
  ) {
    const control = home + '-Storage'
    this.statePath = path.join(control, 'location.json')
    this.guard = new IndexLease({
      root: control,
      leaseDir: path.join(control, 'lease'),
      staleMs: Infinity
    })
    this.state = { schema: 1, root: home, marker: '', copies: [] }
  }
  private read(): State {
    if (!fs.existsSync(this.statePath)) {
      if (
        fs.existsSync(this.statePath + '.initialized') ||
        fs.existsSync(path.join(this.home, profileMarker))
      )
        throw new Error('应用数据位置记录丢失，已停止启动，避免建立空库')
      return this.state
    }
    const current = JSON.parse(fs.readFileSync(this.statePath, 'utf8')) as State
    if (current.schema !== 1 || !Array.isArray(current.copies) || !current.marker)
      throw new Error('应用数据位置记录损坏，请检查 ' + this.statePath)
    requireIdentity(current.root, current.marker)
    return current
  }
  private write(state: State): void {
    const tmp = this.statePath + '.' + randomUUID()
    fs.writeFileSync(tmp, JSON.stringify(state), { mode: 0o600, flag: 'wx', flush: true })
    fs.renameSync(tmp, this.statePath)
    this.state = state
  }
  get root(): string {
    return this.state.root
  }
  private assertCurrent(): void {
    const latest = this.read()
    if (latest.marker !== this.state.marker || latest.pending)
      throw new Error('其他窗口已更改存储计划，请重新启动')
  }
  start(): string {
    fs.mkdirSync(path.dirname(this.statePath), { recursive: true })
    this.state = this.read()
    const upgrade = this.packaged && !!this.state.version && this.version !== this.state.version
    const exclusive =
      !!this.state.pending ||
      upgrade ||
      !this.state.marker ||
      (this.packaged && !this.state.version)
    if (exclusive && !this.guard.acquireExclusive().ok)
      throw new Error('请退出其他 TraceMemo 实例后重试数据迁移')
    try {
      if (exclusive) {
        this.state = this.read()
        if (!this.state.marker) {
          fs.mkdirSync(this.home, { recursive: true })
          directory(this.home)
          const marker = randomUUID()
          fs.writeFileSync(path.join(this.home, profileMarker), marker, { flag: 'wx', mode: 0o600 })
          try {
            this.write({ ...this.state, marker })
          } catch (e) {
            fs.unlinkSync(path.join(this.home, profileMarker))
            throw e
          }
        }
        if (!fs.existsSync(this.statePath + '.initialized'))
          fs.writeFileSync(this.statePath + '.initialized', '1', { flag: 'wx', mode: 0o600 })
        if (this.packaged && this.version !== this.state.version) {
          const config = path.join(this.root, 'settings.json')
          const existing =
            fs.existsSync(config) ||
            fs.existsSync(path.join(this.root, 'IndexedDB')) ||
            fs.existsSync(path.join(this.root, 'Local Storage'))
          if (this.state.version || existing) {
            const before = this.state.version ?? '旧版'
            let external = false
            if (fs.existsSync(config)) {
              try {
                external = !!JSON.parse(fs.readFileSync(config, 'utf8')).indexStorageRoot
              } catch {
                /* Preserve all local databases even if the old settings are malformed. */
              }
            }
            const target = path.join(path.dirname(this.root), 'TraceMemo-Backup-' + randomUUID())
            verifyDestination(target, [this.root], inventory(this.root, external).bytes)
            const marker = randomUUID()
            const copy = verifiedCopy(this.root, target, external, marker)
            const snapshot: Archive = {
              ...copy,
              id: marker,
              marker,
              created: Date.now(),
              root: target,
              kind: 'upgrade',
              version: before,
              external
            }
            this.write({
              ...this.state,
              version: this.version,
              copies: [snapshot, ...this.state.copies],
              notice: '已在版本变更前备份 ' + before + ' 的应用数据'
            })
          } else this.write({ ...this.state, version: this.version })
        }
        if (this.state.pending) {
          try {
            this.execute(this.state.pending)
          } catch (e) {
            this.write({
              ...this.state,
              pending: undefined,
              notice: undefined,
              error: '操作未完成，仍使用原位置。' + message(e)
            })
          }
        }
      }
      if (!this.guard.acquireWriter().ok) throw new Error('其他实例正在迁移应用数据，请稍后重试')
      this.state = this.read()
      requireIdentity(this.root, this.state.marker)
      return this.root
    } finally {
      if (exclusive) this.guard.releaseExclusive()
    }
  }
  close(): void {
    this.guard.releaseWriter()
  }
  summary(external: boolean): ProfileSummary {
    const { root, notice, error, copies } = this.state
    const { bytes, browser, models, backups } = inventory(root, external, true)
    return {
      root,
      custom: !isSamePath(path.dirname(root), path.dirname(this.home)),
      bytes,
      browser,
      models,
      backups,
      notice,
      error,
      copies: copies.map(({ id, kind, root, bytes, created, version }) => ({
        id,
        kind,
        root,
        bytes,
        created,
        version
      }))
    }
  }
  private find(id?: string): Archive {
    const item = this.state.copies.find((c) => c.id === id)
    if (!item || overlap(item.root, this.root)) throw new Error('没有找到独立的历史副本')
    requireIdentity(item.root, item.marker)
    return item
  }
  folder(id?: string): string {
    return id ? this.find(id).root : this.root
  }
  preview(
    request: ProfileRequest,
    parent: string,
    external: boolean,
    protectedPaths: string[]
  ): ProfilePreview {
    this.assertCurrent()
    const { action, id } = request
    if (this.guard.liveWriters().length) throw new Error('请先退出其他 TraceMemo 实例')
    const copy = action === 'restore' || action === 'cleanup' ? this.find(id) : undefined
    const source = copy?.root ?? this.root
    let target: string
    switch (action) {
      case 'move':
        target = path.join(parent, 'TraceMemo-Data')
        break
      case 'default':
        target = unique(this.home)
        break
      case 'backup':
        target = path.join(parent, 'TraceMemo-Backup-' + randomUUID().slice(0, 8))
        break
      case 'restore':
        target = path.join(path.dirname(this.root), 'TraceMemo-Data-' + randomUUID().slice(0, 8))
        break
      case 'cleanup':
        target = this.root
        break
      default:
        throw new Error('未知存储操作')
    }
    const bytes = copy?.bytes ?? inventory(source, external, true).bytes
    const plan: Plan = {
      action,
      source,
      target,
      bytes,
      freeBytes: 0,
      token: randomUUID(),
      id,
      external,
      protectedPaths
    }
    if (action !== 'cleanup') plan.freeBytes = this.checkTarget(plan, bytes)
    this.draft = plan
    return { action, source, target, bytes, freeBytes: plan.freeBytes, token: plan.token }
  }
  private checkTarget(plan: Plan, bytes: number): number {
    return verifyDestination(
      plan.target,
      [
        this.root,
        path.dirname(this.statePath),
        ...plan.protectedPaths,
        ...this.state.copies.map((c) => c.root)
      ],
      bytes
    )
  }
  schedule(token: string): void {
    this.assertCurrent()
    const plan = this.draft
    if (!plan || plan.token !== token) throw new Error('计划已失效，请重新选择')
    if (this.guard.liveWriters().length) throw new Error('请先退出其他 TraceMemo 实例')
    if (plan.action !== 'cleanup') this.checkTarget(plan, plan.bytes)
    this.write({ ...this.state, pending: plan, notice: undefined, error: undefined })
    this.draft = undefined
  }
  private execute(plan: Plan): void {
    const { action, target, external } = plan
    const old = this.state
    const base = { ...old, pending: undefined, error: undefined }
    const archive = action === 'restore' || action === 'cleanup' ? this.find(plan.id) : undefined
    const source = archive?.root ?? old.root
    if (!isSamePath(source, plan.source)) throw new Error('迁移源目录已变化')
    if (action === 'cleanup' && archive) {
      if (
        !isSamePath(target, this.root) ||
        plan.protectedPaths.some((p) => p && overlap(p, source))
      )
        throw new Error('旧副本与受保护目录有重叠，已取消清理')
      const tree = inventory(source, archive.external)
      if (digest(source, tree) !== archive.digest) throw new Error('旧副本内容已变动，已取消清理')
      // Only remove verified files, never recursively delete a supplied path.
      for (const name of tree.files) fs.unlinkSync(path.join(source, name))
      for (const name of tree.dirs.reverse()) fs.rmdirSync(path.join(source, name))
      fs.unlinkSync(path.join(source, profileMarker))
      if (!fs.readdirSync(source).length) fs.rmdirSync(source)
      this.write({
        ...base,
        copies: old.copies.filter((c) => c.id !== archive.id),
        notice: '已清理已核验的副本文件，独立索引与临时文件保留在原处'
      })
      return
    }
    const filter = archive?.external ?? external
    this.checkTarget(plan, inventory(source, filter).bytes)
    const previous = action === 'restore' ? inventory(old.root, external) : null
    const marker = randomUUID()
    const copied = verifiedCopy(source, target, filter, marker, archive?.digest)
    requireIdentity(target, marker)
    const backup = action === 'backup'
    const item: Archive = {
      ...copied,
      ...(previous ? { bytes: previous.bytes, digest: digest(old.root, previous) } : {}),
      id: randomUUID(),
      marker: backup ? marker : old.marker,
      root: backup ? target : old.root,
      version: this.version,
      kind: backup ? 'backup' : 'previous',
      external,
      created: Date.now()
    }
    this.write({
      ...base,
      root: backup ? old.root : target,
      marker: backup ? old.marker : marker,
      copies: [item, ...old.copies],
      notice: backup
        ? '应用数据备份已完成并校验'
        : action === 'restore'
          ? '备份已恢复，原目录仍保留'
          : '应用数据迁移完成，原目录仍保留'
    })
  }
}
