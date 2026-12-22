import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import {
  isInsideRealPath,
  isSamePath,
  realpathOfNearestExisting,
  describeFilesystem,
  getDiskSpace
} from './index-storage/index-storage-paths'

export const profileMarker = '.tracememo-profile-id'
const transient = new Set([
  'GPUCache',
  'Code Cache',
  'DawnGraphiteCache',
  'DawnWebGPUCache',
  'Crashpad',
  'ShaderCache',
  'GrShaderCache',
  'SingletonCookie',
  'SingletonLock',
  'SingletonSocket',
  '.tracememo-lease',
  '.tracememo-target-lease',
  'logs',
  profileMarker
])
const indexes = new Set(['knowledge', 'image-text-index'])
export function overlap(a: string, b: string): boolean {
  return isSamePath(a, b) || isInsideRealPath(a, b) || isInsideRealPath(b, a)
}
export function directory(root: string): void {
  if (
    !path.isAbsolute(root) ||
    !fs.lstatSync(root, { throwIfNoEntry: false })?.isDirectory() ||
    path.relative(realpathOfNearestExisting(root), path.resolve(root)) !== ''
  )
    throw new Error('目录不存在、磁盘未连接或路径包含链接，请检查 ' + root)
  fs.accessSync(root, fs.constants.R_OK | fs.constants.W_OK)
}
export function verifyDestination(root: string, protectedPaths: string[], bytes: number): number {
  const parent = path.dirname(root)
  directory(parent)
  if (
    /^[/\\]{2}/.test(root) ||
    describeFilesystem(parent).network ||
    path.parse(root).root === root ||
    protectedPaths.some((p) => p && overlap(p, root))
  )
    throw new Error('请选择独立的本地文件夹，避开微信、应用、现有数据和索引目录')
  if (fs.lstatSync(root, { throwIfNoEntry: false }))
    throw new Error('目标已存在，请另选父目录，避免覆盖已有文件')
  const disk = getDiskSpace(parent)
  if (!disk || disk.freeBytes < bytes + 16 * 1024 * 1024)
    throw new Error('目标磁盘空间不足或无法检测剩余空间')
  return disk.freeBytes
}
export interface Inventory {
  bytes: number
  browser: number
  models: number
  backups: number
  files: string[]
  dirs: string[]
}

// The profile is copied before Electron opens Chromium and SQLite databases.
// Keep cache/voice-transcripts.sqlite and other durable application caches.
export function inventory(root: string, externalIndex: boolean, live = false): Inventory {
  directory(root)
  const result: Inventory = { bytes: 0, browser: 0, models: 0, backups: 0, files: [], dirs: [] }
  function visit(relative: string): void {
    const folder = path.join(root, relative)
    let entries: fs.Dirent[]
    try {
      entries = fs
        .readdirSync(folder, { withFileTypes: true })
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    } catch (e) {
      if (live && relative && (e as NodeJS.ErrnoException).code === 'ENOENT') return
      throw e
    }
    for (const e of entries) {
      if (!relative && (transient.has(e.name) || (externalIndex && indexes.has(e.name)))) continue
      const name = path.join(relative, e.name)
      const full = path.join(root, name)
      if (e.isSymbolicLink() || (!e.isFile() && !e.isDirectory()))
        throw new Error('发现链接或特殊文件，未迁移 ' + name)
      if (e.isDirectory()) {
        result.dirs.push(name)
        visit(name)
      } else {
        // Chromium can rotate LevelDB LOG files during a live usage estimate.
        const stat = fs.lstatSync(full, { throwIfNoEntry: !live })
        if (!stat) continue
        const size = stat.size
        result.files.push(name)
        result.bytes += size
        const top = name.split(path.sep)[0]
        if (['IndexedDB', 'Local Storage', 'Session Storage', 'WebStorage'].includes(top))
          result.browser += size
        if (top === 'models') result.models += size
        if (top === 'channel-backups') result.backups += size
      }
    }
  }
  visit('')
  return result
}

export function digest(root: string, tree: Inventory): string {
  const hash = createHash('sha256')
  const chunk = Buffer.allocUnsafe(1024 * 1024)
  hash.update(JSON.stringify(tree.dirs))
  for (const name of tree.files) {
    const fd = fs.openSync(path.join(root, name), 'r')
    try {
      const size = fs.fstatSync(fd).size
      hash.update(JSON.stringify([name, size]))
      let length: number
      while ((length = fs.readSync(fd, chunk, 0, chunk.length, null)) > 0)
        hash.update(chunk.subarray(0, length))
    } finally {
      fs.closeSync(fd)
    }
  }
  return hash.digest('hex')
}
export function verifiedCopy(
  source: string,
  target: string,
  externalIndex: boolean,
  id: string,
  expected?: string
): { digest: string; bytes: number } {
  const tree = inventory(source, externalIndex)
  const original = digest(source, tree)
  if (expected && original !== expected) throw new Error('备份已变化，无法恢复。当前数据未替换')
  const stage = target + '.partial-' + randomUUID()
  fs.mkdirSync(stage, { mode: 0o700 })
  try {
    // Never merge a pre-existing directory, including a previous interrupted transfer.
    for (const name of tree.dirs) fs.mkdirSync(path.join(stage, name), { mode: 0o700 })
    for (const name of tree.files)
      fs.copyFileSync(path.join(source, name), path.join(stage, name), fs.constants.COPYFILE_EXCL)
    if (
      digest(stage, inventory(stage, externalIndex)) !== original ||
      digest(source, inventory(source, externalIndex)) !== original
    )
      throw new Error('复制后校验未通过，保留原目录，请关闭其他实例后重试')
    fs.writeFileSync(path.join(stage, profileMarker), id, { flag: 'wx', mode: 0o600 })
    if (fs.lstatSync(target, { throwIfNoEntry: false })) throw new Error('目标已被占用，请更换目录')
    fs.renameSync(stage, target)
  } catch (error) {
    // Only this call's newly created staging directory can be discarded.
    if (
      fs.lstatSync(stage, { throwIfNoEntry: false })?.isDirectory() &&
      path.dirname(stage) === path.dirname(target) &&
      !overlap(stage, source)
    ) {
      try {
        fs.rmSync(stage, { recursive: true, force: true })
      } catch {
        /* Keep original error and leave the source intact. */
      }
    }
    throw error
  }
  return { digest: original, bytes: tree.bytes }
}
