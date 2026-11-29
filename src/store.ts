// Filesystem-backed notes store: one versioned JSON file per note under a configurable
// directory, atomic writes, tombstones, backups outside the collection, external-change
// detection with recoverable conflicts. Pure Node fs; the worker is the only writer.

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {
  applyPatch,
  createNote,
  validateMeta,
  validateNote,
  validateTombstone
} from './note'
import { SCHEMA_VERSION, type Note, type NoteInput, type NotePatch, type StorageState, type StorageStatus, type Tombstone } from './types'

export interface StoreOptions {
  /** Authoritative notes root (contains notes/, deleted/, meta.json). */
  dir: string
  /** Machine-local backup directory, kept OUTSIDE dir. */
  backupDir: string
  machineId: string
  /** Create dir when missing. False for a user-configured folder that must exist. */
  createIfMissing: boolean
  now?: () => number
  uuid?: () => string
  log?: (message: string) => void
}

export interface LoadResult {
  notes: Note[]
  status: StorageStatus
  error?: string
  created: boolean
}

export interface RefreshResult {
  changed: boolean
  conflicts: number
  errors: string[]
}

const NOTE_DIR = 'notes'
const DELETED_DIR = 'deleted'
const CONFLICTS_DIR = 'conflicts'
const CORRUPT_DIR = 'corrupt'
const META_FILE = 'meta.json'
const BACKUP_LIMIT = 200

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex')
}

/** Deterministic JSON (sorted keys) so semantic equality survives key order. */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  const entries = Object.keys(value as Record<string, unknown>)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
  return `{${entries.join(',')}}`
}

function atomicWrite(file: string, data: string): void {
  const tmp = `${file}.tmp-${crypto.randomBytes(4).toString('hex')}`
  const fd = fs.openSync(tmp, 'w')
  try {
    fs.writeFileSync(fd, data, 'utf8')
    fs.fsyncSync(fd)
  } catch (error) {
    try {
      fs.closeSync(fd)
    } catch {
      /* ignore */
    }
    fs.rmSync(tmp, { force: true })
    throw error
  }
  fs.closeSync(fd)
  try {
    fs.renameSync(tmp, file)
  } catch (error) {
    fs.rmSync(tmp, { force: true })
    throw error
  }
}

export class NoteStore {
  readonly dir: string
  readonly backupDir: string
  private readonly machineId: string
  private readonly createIfMissing: boolean
  private readonly now: () => number
  private readonly uuid: () => string
  private readonly log: (message: string) => void

  private notes = new Map<string, Note>()
  private syncedHash = new Map<string, string>()
  private syncedCanonical = new Map<string, string>()
  private tombstones = new Map<string, Tombstone>()
  private meta: { createdAt: number; seq: number } = { createdAt: 0, seq: 0 }
  private rev = 0
  private status: StorageStatus = 'error'
  private statusError: string | undefined
  private chain: Promise<unknown> = Promise.resolve()
  private watcher: fs.FSWatcher | null = null
  private poll: ReturnType<typeof setInterval> | null = null
  private lastMtimes = ''
  private onChange: ((rev: number) => void) | null = null
  private refreshing = false

  constructor(options: StoreOptions) {
    this.dir = options.dir
    this.backupDir = options.backupDir
    this.machineId = options.machineId
    this.createIfMissing = options.createIfMissing
    this.now = options.now ?? (() => Date.now())
    this.uuid = options.uuid ?? (() => crypto.randomUUID())
    this.log = options.log ?? (() => {})
  }

  get notesDir(): string {
    return path.join(this.dir, NOTE_DIR)
  }

  get deletedDir(): string {
    return path.join(this.dir, DELETED_DIR)
  }

  get conflictsDir(): string {
    return path.join(this.dir, CONFLICTS_DIR)
  }

  get corruptDir(): string {
    return path.join(this.dir, CORRUPT_DIR)
  }

  get metaFile(): string {
    return path.join(this.dir, META_FILE)
  }

  get revision(): number {
    return this.rev
  }

  get currentStatus(): StorageState {
    const state: StorageState = { status: this.status, dir: this.dir, conflicts: this.conflictCount() }
    if (this.statusError !== undefined) state.error = this.statusError
    return state
  }

  list(): Note[] {
    return [...this.notes.values()]
  }

  get(id: string): Note | undefined {
    return this.notes.get(id)
  }

  private conflictCount(): number {
    try {
      return fs.readdirSync(this.conflictsDir).filter((name) => name.endsWith('.json')).length
    } catch {
      return 0
    }
  }

  /** Loads the collection from disk. Never throws; never deletes user data. */
  async load(): Promise<LoadResult> {
    return this.enqueue(async () => {
      let created = false
      let stat: fs.Stats | null = null
      try {
        stat = fs.statSync(this.dir)
      } catch {
        stat = null
      }
      if (!stat) {
        if (!this.createIfMissing) {
          this.status = 'missing-dir'
          this.statusError = `Notes folder does not exist: ${this.dir}`
          return { notes: [], status: this.status, error: this.statusError, created }
        }
        fs.mkdirSync(this.notesDir, { recursive: true })
        fs.mkdirSync(this.deletedDir, { recursive: true })
        this.writeMeta(this.now())
        created = true
      } else if (!stat.isDirectory()) {
        this.status = 'error'
        this.statusError = `Notes path is not a folder: ${this.dir}`
        return { notes: [], status: this.status, error: this.statusError, created }
      }
      fs.mkdirSync(this.notesDir, { recursive: true })
      fs.mkdirSync(this.deletedDir, { recursive: true })

      this.loadMeta()
      this.tombstones = this.scanTombstones()
      const { notes, errors } = this.scanNotes()
      for (const note of notes) {
        // A tombstone newer than the note means another machine permanently deleted it.
        const tomb = this.tombstones.get(note.id)
        if (tomb && tomb.deletedAt >= note.updatedAt) {
          this.removeNoteFile(note.id)
          continue
        }
        this.notes.set(note.id, note)
      }
      for (const [id, tomb] of this.tombstones) {
        if (!this.notes.has(id)) continue
        const note = this.notes.get(id)!
        if (tomb.deletedAt < note.updatedAt) {
          // Note changed after the deletion elsewhere: keep the note, preserve the tombstone as a conflict.
          this.preserveConflict(`tombstone-${id}-${tomb.deletedAt}`, JSON.stringify(tomb, null, 1))
          this.tombstones.delete(id)
        }
      }
      this.status = 'ok'
      this.statusError = undefined
      this.recomputeMtimes()
      this.rev += 1
      if (errors.length > 0) this.log(`post-it: ${errors.length} invalid note file(s) moved to corrupt/`)
      return { notes: this.list(), status: this.status, created }
    })
  }

  private writeMeta(now: number): void {
    const meta = { v: SCHEMA_VERSION, app: 'post-it', createdAt: this.meta.createdAt || now, seq: this.meta.seq }
    this.meta = { createdAt: meta.createdAt, seq: meta.seq }
    atomicWrite(this.metaFile, `${JSON.stringify(meta, null, 1)}\n`)
  }

  private loadMeta(): void {
    try {
      const raw = fs.readFileSync(this.metaFile, 'utf8')
      const parsed = validateMeta(JSON.parse(raw))
      if (parsed) {
        this.meta = parsed
        return
      }
      this.moveToCorrupt(META_FILE, raw)
      this.log('post-it: meta.json was invalid; recreated (notes untouched)')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.log(`post-it: meta.json unreadable: ${(error as Error).message}`)
      }
    }
    if (!this.meta.createdAt) {
      this.meta = { createdAt: this.now(), seq: 0 }
      this.writeMeta(this.now())
    }
  }

  private scanTombstones(): Map<string, Tombstone> {
    const out = new Map<string, Tombstone>()
    let entries: string[] = []
    try {
      entries = fs.readdirSync(this.deletedDir)
    } catch {
      return out
    }
    for (const name of entries) {
      if (!name.endsWith('.json') || name.includes('.tmp-')) continue
      try {
        const raw = fs.readFileSync(path.join(this.deletedDir, name), 'utf8')
        const tomb = validateTombstone(JSON.parse(raw))
        if (tomb) out.set(tomb.id, tomb)
        else this.moveToCorrupt(path.join(DELETED_DIR, name), raw)
      } catch (error) {
        this.log(`post-it: unreadable tombstone ${name}: ${(error as Error).message}`)
      }
    }
    return out
  }

  private scanNotes(): { notes: Note[]; errors: string[] } {
    const out: Note[] = []
    const errors: string[] = []
    let entries: string[] = []
    try {
      entries = fs.readdirSync(this.notesDir)
    } catch {
      return { notes: out, errors }
    }
    for (const name of entries) {
      if (!name.endsWith('.json') || name.includes('.tmp-')) continue
      const file = path.join(this.notesDir, name)
      try {
        const raw = fs.readFileSync(file, 'utf8')
        const note = validateNote(JSON.parse(raw), { now: this.now(), origin: this.machineId })
        if (!note) {
          errors.push(name)
          this.moveToCorrupt(path.join(NOTE_DIR, name), raw)
          continue
        }
        this.syncedHash.set(note.id, sha256(raw))
        this.syncedCanonical.set(note.id, canonical(note))
        out.push(note)
      } catch (error) {
        errors.push(name)
        try {
          this.moveToCorrupt(path.join(NOTE_DIR, name), fs.readFileSync(file, 'utf8'))
        } catch {
          /* file vanished mid-scan */
        }
        this.log(`post-it: unreadable note file ${name}: ${(error as Error).message}`)
      }
    }
    return { notes: out, errors }
  }

  private moveToCorrupt(relative: string, raw: string): void {
    try {
      fs.mkdirSync(this.corruptDir, { recursive: true })
      const name = `${path.basename(relative).replace(/\.json$/, '')}-${this.now()}.json`
      atomicWrite(path.join(this.corruptDir, name), raw)
    } catch (error) {
      this.log(`post-it: could not preserve corrupt file ${relative}: ${(error as Error).message}`)
    }
  }

  private preserveConflict(label: string, raw: string): void {
    try {
      fs.mkdirSync(this.conflictsDir, { recursive: true })
      atomicWrite(path.join(this.conflictsDir, `${label}-${this.now()}.json`), raw)
    } catch (error) {
      this.log(`post-it: could not preserve conflict ${label}: ${(error as Error).message}`)
    }
  }

  private backupFile(file: string, label: string): void {
    try {
      if (!fs.existsSync(file)) return
      fs.mkdirSync(this.backupDir, { recursive: true })
      const name = `${path.basename(file, '.json')}.${label}-${this.now()}.json`
      fs.copyFileSync(file, path.join(this.backupDir, name))
      // Cap the backup folder.
      const entries = fs.readdirSync(this.backupDir).filter((n) => n.endsWith('.json')).sort()
      while (entries.length > BACKUP_LIMIT) {
        fs.rmSync(path.join(this.backupDir, entries.shift()!), { force: true })
      }
    } catch (error) {
      this.log(`post-it: backup failed for ${file}: ${(error as Error).message}`)
    }
  }

  private noteFile(id: string): string {
    return path.join(this.notesDir, `${id}.json`)
  }

  private removeNoteFile(id: string): void {
    try {
      this.backupFile(this.noteFile(id), 'removed')
      fs.rmSync(this.noteFile(id), { force: true })
    } catch (error) {
      this.log(`post-it: could not remove ${id}: ${(error as Error).message}`)
    }
  }

  private writeNote(note: Note): void {
    const file = this.noteFile(note.id)
    const raw = `${JSON.stringify(note, null, 1)}\n`
    fs.mkdirSync(this.notesDir, { recursive: true })
    if (fs.existsSync(file)) this.backupFile(file, 'prev')
    atomicWrite(file, raw)
    this.syncedHash.set(note.id, sha256(raw))
    this.syncedCanonical.set(note.id, canonical(note))
  }

  private enqueue<T>(job: () => T | Promise<T>): Promise<T> {
    const run = this.chain.then(job, job)
    this.chain = run.then(
      () => undefined,
      () => undefined
    )
    return run as Promise<T>
  }

  private bump(note?: Note): void {
    if (note) this.notes.set(note.id, note)
    this.rev += 1
    this.onChange?.(this.rev)
  }

  private assertWritable(): void {
    if (this.status !== 'ok') {
      throw new Error(this.statusError ?? `Notes folder is not writable (${this.status})`)
    }
  }

  async create(input: NoteInput): Promise<Note> {
    return this.enqueue(() => {
      this.assertWritable()
      this.meta.seq += 1
      const note = createNote(input, { id: this.uuid(), now: this.now(), seq: this.meta.seq, origin: this.machineId })
      this.writeNote(note)
      this.writeMeta(this.now())
      this.bump(note)
      return note
    })
  }

  async update(id: string, patch: NotePatch): Promise<Note | null> {
    return this.enqueue(() => {
      this.assertWritable()
      this.guardNote(id) // never overwrite an external change we have not merged
      const current = this.notes.get(id)
      if (!current) return null
      const next = applyPatch(current, patch, this.now(), this.machineId)
      this.writeNote(next)
      this.bump(next)
      return next
    })
  }

  async destroy(id: string): Promise<boolean> {
    return this.enqueue(() => {
      this.assertWritable()
      this.guardNote(id)
      const current = this.notes.get(id)
      if (!current) return false
      const tombstone: Tombstone = { v: 1, id, deletedAt: this.now(), origin: this.machineId }
      this.backupFile(this.noteFile(id), 'deleted')
      const tombRaw = `${JSON.stringify(tombstone, null, 1)}\n`
      fs.mkdirSync(this.deletedDir, { recursive: true })
      atomicWrite(path.join(this.deletedDir, `${id}.json`), tombRaw)
      this.tombstones.set(id, tombstone)
      fs.rmSync(this.noteFile(id), { force: true })
      this.notes.delete(id)
      this.syncedHash.delete(id)
      this.syncedCanonical.delete(id)
      this.rev += 1
      this.onChange?.(this.rev)
      return true
    })
  }

  /** Applies a full ordering map for one section (from drag-and-drop). */
  async reorder(orders: ReadonlyMap<string, number>): Promise<void> {
    return this.enqueue(() => {
      this.assertWritable()
      for (const [id, order] of orders) {
        const note = this.notes.get(id)
        if (!note || note.order === order) continue
        const next = { ...note, order, updatedAt: this.now(), origin: this.machineId }
        this.writeNote(next)
        this.notes.set(id, next)
      }
      this.rev += 1
      this.onChange?.(this.rev)
    })
  }

  /**
   * Before any write to a note, merges external changes to that note (another machine or a
   * sync provider). The loser of a concurrent modification is preserved in backups/ and, when
   * both sides changed since the last sync, in conflicts/.
   */
  private guardNote(id: string): void {
    const file = this.noteFile(id)
    let raw: string | null = null
    try {
      raw = fs.readFileSync(file, 'utf8')
    } catch {
      raw = null
    }
    const synced = this.syncedHash.get(id)
    if (raw === null) {
      if (synced !== undefined) {
        const mem = this.notes.get(id)
        if (mem) this.preserveConflict(`note-removed-${id}`, canonical(mem))
        this.notes.delete(id)
        this.syncedHash.delete(id)
        this.syncedCanonical.delete(id)
      }
      return
    }
    const diskHash = sha256(raw)
    if (diskHash === synced) return
    let diskNote: Note | null = null
    try {
      diskNote = validateNote(JSON.parse(raw), { now: this.now(), origin: this.machineId })
    } catch {
      diskNote = null
    }
    if (!diskNote) {
      this.moveToCorrupt(path.join(NOTE_DIR, `${id}.json`), raw)
      return
    }
    const tomb = this.scanTombstones().get(id)
    if (tomb && tomb.deletedAt >= diskNote.updatedAt) {
      this.removeNoteFile(id)
      this.notes.delete(id)
      this.syncedHash.delete(id)
      this.syncedCanonical.delete(id)
      return
    }
    const mem = this.notes.get(id)
    const diskCanonical = canonical(diskNote)
    if (!mem) {
      this.notes.set(id, diskNote)
    } else {
      const memCanonical = canonical(mem)
      if (memCanonical === diskCanonical) {
        // same content, different bytes
      } else if (memCanonical === this.syncedCanonical.get(id)) {
        // only the disk changed: adopt
        this.notes.set(id, diskNote)
      } else {
        // both changed since last sync: preserve both, last writer wins
        this.preserveConflict(`note-${id}`, raw)
        const diskWins =
          diskNote.updatedAt > mem.updatedAt ||
          (diskNote.updatedAt === mem.updatedAt && (diskNote.origin ?? '') > (mem.origin ?? ''))
        if (diskWins) this.notes.set(id, diskNote)
      }
    }
    this.syncedHash.set(id, diskHash)
    this.syncedCanonical.set(id, canonical(this.notes.get(id) ?? diskNote))
  }

  // ---------------------------------------------------------------- external changes

  private dirMtimes(): string {
    const parts: string[] = []
    for (const dir of [this.notesDir, this.deletedDir, this.metaFile]) {
      try {
        parts.push(String(fs.statSync(dir).mtimeMs))
      } catch {
        parts.push('x')
      }
    }
    return parts.join('|')
  }

  private recomputeMtimes(): void {
    this.lastMtimes = this.dirMtimes()
  }

  /** Cheap check used before serving reads: reloads only when the folder changed on disk. */
  async refreshIfChanged(): Promise<RefreshResult> {
    if (this.status !== 'ok') return { changed: false, conflicts: this.conflictCount(), errors: [] }
    const now = this.dirMtimes()
    if (now === this.lastMtimes) return { changed: false, conflicts: this.conflictCount(), errors: [] }
    return this.refresh()
  }

  /** Full rescan + merge with the in-memory state. Conflict losers are preserved in conflicts/. */
  async refresh(): Promise<RefreshResult> {
    if (this.refreshing) return { changed: false, conflicts: this.conflictCount(), errors: [] }
    this.refreshing = true
    try {
      return await this.enqueue(() => this.mergeFromDisk())
    } finally {
      this.refreshing = false
    }
  }

  private mergeFromDisk(): RefreshResult {
    const errors: string[] = []
    if (this.status !== 'ok') return { changed: false, conflicts: this.conflictCount(), errors }
    let changed = false
    let tombstones: Map<string, Tombstone>
    try {
      tombstones = this.scanTombstones()
    } catch (error) {
      this.status = 'error'
      this.statusError = `Notes folder unreadable: ${(error as Error).message}`
      return { changed: false, conflicts: this.conflictCount(), errors: [this.statusError] }
    }

    // New/changed tombstones.
    for (const [id, tomb] of tombstones) {
      const prev = this.tombstones.get(id)
      if (!prev || prev.deletedAt !== tomb.deletedAt) {
        this.tombstones.set(id, tomb)
        changed = true
      }
    }

    let entries: string[] = []
    try {
      entries = fs.readdirSync(this.notesDir)
    } catch (error) {
      this.status = 'error'
      this.statusError = `Notes folder unreadable: ${(error as Error).message}`
      return { changed: false, conflicts: this.conflictCount(), errors: [this.statusError] }
    }
    const seen = new Set<string>()
    for (const name of entries) {
      if (!name.endsWith('.json') || name.includes('.tmp-')) continue
      const file = path.join(this.notesDir, name)
      let raw: string
      try {
        raw = fs.readFileSync(file, 'utf8')
      } catch {
        continue
      }
      const diskHash = sha256(raw)
      const diskNote = (() => {
        try {
          return validateNote(JSON.parse(raw), { now: this.now(), origin: this.machineId })
        } catch {
          return null
        }
      })()
      if (!diskNote) {
        errors.push(name)
        this.moveToCorrupt(path.join(NOTE_DIR, name), raw)
        continue
      }
      seen.add(diskNote.id)
      const synced = this.syncedHash.get(diskNote.id)
      const mem = this.notes.get(diskNote.id)
      const diskCanonical = canonical(diskNote)

      // Tombstone wins over a stale note file.
      const tomb = tombstones.get(diskNote.id)
      if (tomb && tomb.deletedAt >= diskNote.updatedAt) {
        this.removeNoteFile(diskNote.id)
        if (mem) {
          this.notes.delete(diskNote.id)
          this.syncedHash.delete(diskNote.id)
          this.syncedCanonical.delete(diskNote.id)
          changed = true
        }
        continue
      }

      if (diskHash === synced) {
        // No external change. If memory drifted (should not normally), push memory to disk.
        if (mem && canonical(mem) !== this.syncedCanonical.get(diskNote.id)) {
          this.writeNote(mem)
          changed = true
        }
        continue
      }
      if (!mem) {
        this.notes.set(diskNote.id, diskNote)
        this.syncedHash.set(diskNote.id, diskHash)
        this.syncedCanonical.set(diskNote.id, diskCanonical)
        changed = true
        continue
      }
      const memCanonical = canonical(mem)
      if (memCanonical === diskCanonical) {
        this.syncedHash.set(diskNote.id, diskHash)
        this.syncedCanonical.set(diskNote.id, diskCanonical)
        continue
      }
      const localChanged = memCanonical !== this.syncedCanonical.get(diskNote.id)
      if (localChanged) {
        // Both sides changed since the last sync: keep both, last-writer-wins by (updatedAt, origin).
        this.preserveConflict(`note-${diskNote.id}`, raw)
        const diskWins =
          diskNote.updatedAt > mem.updatedAt ||
          (diskNote.updatedAt === mem.updatedAt && (diskNote.origin ?? '') > (mem.origin ?? ''))
        if (diskWins) {
          this.notes.set(diskNote.id, diskNote)
          this.syncedHash.set(diskNote.id, diskHash)
          this.syncedCanonical.set(diskNote.id, diskCanonical)
        } else {
          this.writeNote(mem)
        }
        changed = true
      } else {
        // Only the disk changed: adopt it.
        this.notes.set(diskNote.id, diskNote)
        this.syncedHash.set(diskNote.id, diskHash)
        this.syncedCanonical.set(diskNote.id, diskCanonical)
        changed = true
      }
    }

    // Files that vanished without a tombstone: preserve the memory copy, then drop it.
    for (const id of [...this.syncedHash.keys()]) {
      if (seen.has(id)) continue
      const mem = this.notes.get(id)
      if (!mem) {
        this.syncedHash.delete(id)
        this.syncedCanonical.delete(id)
        continue
      }
      if (!fs.existsSync(this.noteFile(id))) {
        this.preserveConflict(`note-removed-${id}`, canonical(mem))
        this.notes.delete(id)
        this.syncedHash.delete(id)
        this.syncedCanonical.delete(id)
        changed = true
      }
    }

    // Tombstones applied to notes we hold.
    for (const [id, tomb] of tombstones) {
      const mem = this.notes.get(id)
      if (mem && tomb.deletedAt >= mem.updatedAt) {
        this.removeNoteFile(id)
        this.notes.delete(id)
        this.syncedHash.delete(id)
        this.syncedCanonical.delete(id)
        changed = true
      }
    }

    this.recomputeMtimes()
    if (changed) {
      this.rev += 1
      this.onChange?.(this.rev)
    }
    return { changed, conflicts: this.conflictCount(), errors }
  }

  // ---------------------------------------------------------------- watching

  /** Watches the collection for external changes (sync providers, other machines). */
  startWatch(onChange: (rev: number) => void): void {
    this.onChange = onChange
    let debounce: ReturnType<typeof setTimeout> | null = null
    const schedule = () => {
      if (debounce) clearTimeout(debounce)
      debounce = setTimeout(() => {
        void this.refresh().then((result) => {
          if (result.errors.length > 0) this.log(`post-it: external change errors: ${result.errors.join(', ')}`)
        })
      }, 150)
    }
    try {
      this.watcher = fs.watch(this.dir, { persistent: false }, (_event, name) => {
        if (!name || name === META_FILE || name === NOTE_DIR || name === DELETED_DIR) schedule()
      })
      this.watcher.on('error', (error) => this.log(`post-it: watch error: ${error.message}`))
    } catch (error) {
      this.log(`post-it: watch failed: ${(error as Error).message}`)
    }
    // Polling fallback (some sync providers only update mtimes, and fs.watch can miss events).
    this.poll = setInterval(() => {
      void this.refreshIfChanged()
    }, 3000)
    this.poll.unref?.()
  }

  stopWatch(): void {
    this.watcher?.close()
    this.watcher = null
    if (this.poll) clearInterval(this.poll)
    this.poll = null
    this.onChange = null
  }
}
