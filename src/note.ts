// Pure note domain logic: creation, validation, migration, search, ordering, prompts.
// No fs, no host calls — unit-testable in plain Node.

import {
  MAX_BODY_LENGTH,
  MAX_TITLE_LENGTH,
  NOTE_COLORS,
  NOTE_FILE_VERSION,
  SCHEMA_VERSION,
  isNoteColorId,
  type Note,
  type NoteAssociation,
  type NoteColorId,
  type NoteInput,
  type NotePatch,
  type NoteState,
  type ProjectRef,
  type Tombstone,
  type WorkspaceRef
} from './types'

export const NOTE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

export function isNoteId(value: unknown): value is string {
  return typeof value === 'string' && NOTE_ID_PATTERN.test(value)
}

export function createUuid(random: () => number = Math.random): string {
  // RFC4122 v4, from the injected rng so tests are deterministic.
  const bytes = new Uint8Array(16)
  for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const clampText = (value: unknown, max: number): string => {
  if (typeof value !== 'string') return ''
  return value.length > max ? value.slice(0, max) : value
}

export function isEmptyNote(title: string, body: string): boolean {
  return title.trim() === '' && body.trim() === ''
}

export function createNote(
  input: NoteInput,
  opts: { id: string; now: number; seq: number; origin?: string }
): Note {
  const now = opts.now
  return {
    v: NOTE_FILE_VERSION,
    id: opts.id,
    title: clampText(input.title ?? '', MAX_TITLE_LENGTH),
    body: clampText(input.body ?? '', MAX_BODY_LENGTH),
    color: input.color && isNoteColorId(input.color) ? input.color : 'default',
    pinned: input.pinned === true,
    state: 'active',
    order: input.order ?? opts.seq,
    association: normalizeAssociation(input.association ?? null),
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    trashedAt: null,
    origin: opts.origin
  }
}

export function normalizeAssociation(value: unknown): NoteAssociation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { project: null, workspace: null }
  const raw = value as Record<string, unknown>
  const project = normalizeProjectRef(raw.project)
  const workspace = normalizeWorkspaceRef(raw.workspace)
  return { project, workspace }
}

function normalizeProjectRef(value: unknown): ProjectRef | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  if (typeof raw.id !== 'string' || !raw.id) return null
  return {
    id: raw.id.slice(0, 256),
    name: typeof raw.name === 'string' ? raw.name.slice(0, 256) : raw.id,
    path: typeof raw.path === 'string' ? raw.path.slice(0, 4096) : undefined,
    remote: typeof raw.remote === 'string' ? raw.remote : raw.remote === null ? null : undefined,
    hostId: typeof raw.hostId === 'string' ? raw.hostId : raw.hostId === null ? null : undefined
  }
}

function normalizeWorkspaceRef(value: unknown): WorkspaceRef | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  if (typeof raw.id !== 'string' || !raw.id) return null
  return {
    id: raw.id.slice(0, 256),
    name: typeof raw.name === 'string' ? raw.name.slice(0, 256) : raw.id,
    branch: typeof raw.branch === 'string' ? raw.branch : raw.branch === null ? null : undefined,
    path: typeof raw.path === 'string' ? raw.path.slice(0, 4096) : undefined,
    hostId: typeof raw.hostId === 'string' ? raw.hostId : raw.hostId === null ? null : undefined,
    projectId: typeof raw.projectId === 'string' ? raw.projectId : raw.projectId === null ? null : undefined
  }
}

const NOTE_STATES: readonly NoteState[] = ['active', 'archived', 'trashed']

function asFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/**
 * Validates an unknown parsed JSON value into a Note, migrating older versions.
 * Returns null when the value cannot be a note at all (bad id, wrong types).
 */
export function validateNote(raw: unknown, opts: { now: number; origin?: string }): Note | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  if (!isNoteId(value.id)) return null
  const version = typeof value.v === 'number' ? value.v : 1
  if (version > NOTE_FILE_VERSION) return null // from a newer plugin; leave it alone
  const migrated = migrateNote(value, version)
  const note: Note = {
    v: NOTE_FILE_VERSION,
    id: migrated.id as string,
    title: clampText(migrated.title, MAX_TITLE_LENGTH),
    body: clampText(migrated.body, MAX_BODY_LENGTH),
    color: isNoteColorId(migrated.color) ? migrated.color : 'default',
    pinned: migrated.pinned === true,
    state: NOTE_STATES.includes(migrated.state as NoteState) ? (migrated.state as NoteState) : 'active',
    order: asFiniteNumber(migrated.order, 0),
    association: normalizeAssociation(migrated.association),
    createdAt: asFiniteNumber(migrated.createdAt, opts.now),
    updatedAt: asFiniteNumber(migrated.updatedAt, opts.now),
    archivedAt: typeof migrated.archivedAt === 'number' ? migrated.archivedAt : null,
    trashedAt: typeof migrated.trashedAt === 'number' ? migrated.trashedAt : null,
    origin: typeof migrated.origin === 'string' ? migrated.origin : opts.origin
  }
  return note
}

function migrateNote(value: Record<string, unknown>, fromVersion: number): Record<string, unknown> {
  // v1 is the only version so far; keep the seam explicit for future migrations.
  if (fromVersion >= NOTE_FILE_VERSION) return value
  return { ...value, v: NOTE_FILE_VERSION }
}

export function validateTombstone(raw: unknown): Tombstone | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  if (!isNoteId(value.id)) return null
  if (typeof value.deletedAt !== 'number' || !Number.isFinite(value.deletedAt)) return null
  return {
    v: NOTE_FILE_VERSION,
    id: value.id,
    deletedAt: value.deletedAt,
    origin: typeof value.origin === 'string' ? value.origin : undefined
  }
}

export function validateMeta(raw: unknown): { createdAt: number; seq: number } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  if (value.app !== 'post-it') return null
  if (typeof value.v !== 'number') return null
  if (value.v > SCHEMA_VERSION) return null
  return {
    createdAt: asFiniteNumber(value.createdAt, Date.now()),
    seq: asFiniteNumber(value.seq, 0)
  }
}

export function applyPatch(note: Note, patch: NotePatch, now: number, origin?: string): Note {
  const next: Note = { ...note }
  if (patch.title !== undefined) next.title = clampText(patch.title, MAX_TITLE_LENGTH)
  if (patch.body !== undefined) next.body = clampText(patch.body, MAX_BODY_LENGTH)
  if (patch.color !== undefined && isNoteColorId(patch.color)) next.color = patch.color
  if (patch.pinned !== undefined) next.pinned = patch.pinned === true
  if (patch.state !== undefined && NOTE_STATES.includes(patch.state)) {
    next.state = patch.state
    if (patch.state === 'archived') next.archivedAt = now
    if (patch.state === 'active') {
      next.archivedAt = null
      next.trashedAt = null
    }
    if (patch.state === 'trashed') next.trashedAt = now
  }
  if (patch.association !== undefined) next.association = normalizeAssociation(patch.association)
  if (patch.order !== undefined && Number.isFinite(patch.order)) next.order = patch.order
  next.updatedAt = now
  if (origin) next.origin = origin
  return next
}

/** The outgoing agent prompt: title and body, separated by a blank line. Never rewritten. */
export function buildPrompt(note: Pick<Note, 'title' | 'body'>): string {
  const title = note.title.trim()
  const body = note.body
  if (title === '') return body
  if (body.trim() === '') return title
  return `${title}\n\n${body}`
}

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi

/** Recognizes safe http(s) URLs in plain text; used for clickable links. Returns match ranges. */
export function findLinks(text: string): { url: string; start: number; end: number }[] {
  const out: { url: string; start: number; end: number }[] = []
  URL_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = URL_RE.exec(text)) !== null) {
    let url = match[0]
    // Trim trailing punctuation that is almost never part of the URL.
    while (/[.,;:!?)\]]/.test(url.charAt(url.length - 1))) url = url.slice(0, -1)
    if (url.length > 8) out.push({ url, start: match.index, end: match.index + url.length })
  }
  return out
}

export function noteSearchText(note: Note): string {
  const parts = [note.title, note.body]
  const assoc = note.association
  if (assoc?.project) parts.push(assoc.project.name, assoc.project.remote ?? '', assoc.project.path ?? '')
  if (assoc?.workspace) parts.push(assoc.workspace.name, assoc.workspace.branch ?? '', assoc.workspace.path ?? '')
  return parts.join('\n').toLowerCase()
}

export function matchesSearch(note: Note, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (q === '') return true
  return noteSearchText(note).includes(q)
}

export type BoardFilter = 'all' | 'project' | 'none'

/** Whether a note belongs to the given local project, matching by id, remote or path. */
export function noteMatchesProject(note: Note, project: Pick<ProjectRef, 'id' | 'remote' | 'path'> | null | undefined): boolean {
  const ref = note.association?.project
  if (!ref || !project) return false
  if (ref.id === project.id) return true
  if (ref.remote && project.remote && ref.remote === project.remote) return true
  if (ref.path && project.path && pathsEqual(ref.path, project.path)) return true
  return false
}

export function pathsEqual(a: string, b: string): boolean {
  const norm = (p: string) => p.replace(/\/+$/, '').toLowerCase()
  return norm(a) === norm(b)
}

export function applyFilter(note: Note, filter: BoardFilter, currentProject: Pick<ProjectRef, 'id' | 'remote' | 'path'> | null | undefined): boolean {
  if (filter === 'none') return !note.association?.project
  if (filter === 'project') return noteMatchesProject(note, currentProject)
  return true
}

/** Deterministic board order: pinned first, then manual order, then id for stability. */
export function compareNotes(a: Note, b: Note): number {
  if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
  if (a.order !== b.order) return a.order - b.order
  if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

export function sortNotes(notes: readonly Note[]): Note[] {
  return [...notes].sort(compareNotes)
}

export type Section = 'pinned' | 'others'

export function sectionOf(note: Note): Section {
  return note.pinned ? 'pinned' : 'others'
}

/**
 * Computes new order values after moving `draggedId` before `targetId` (or to the end when
 * targetId is null) within a section. Returns a map of id -> new order; the section is
 * renormalized to 1..n so ordering survives restarts deterministically.
 */
export function computeReorder(sectionNotes: readonly Note[], draggedId: string, targetId: string | null): Map<string, number> {
  const ordered = sortNotes(sectionNotes).map((n) => n.id)
  const from = ordered.indexOf(draggedId)
  if (from === -1) return new Map()
  ordered.splice(from, 1)
  let to = targetId ? ordered.indexOf(targetId) : -1
  if (to === -1) to = ordered.length
  ordered.splice(to, 0, draggedId)
  const out = new Map<string, number>()
  ordered.forEach((id, index) => out.set(id, index + 1))
  return out
}

/** Order for a note that just joined a section: the beginning of it. */
export function orderForNewSectionMember(sectionNotes: readonly Note[]): number {
  if (sectionNotes.length === 0) return 0
  return Math.min(...sectionNotes.map((n) => n.order)) - 1
}

export function isDefaultColor(color: NoteColorId): boolean {
  return color === 'default' || !NOTE_COLORS.includes(color)
}
