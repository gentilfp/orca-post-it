// Post-it domain model. Pure types + constants; no host or fs code here.

export const SCHEMA_VERSION = 1
export const NOTE_FILE_VERSION = 1

/** Semantic color ids; src/palette.ts resolves them to concrete colors per theme. */
export const NOTE_COLORS = [
  'default',
  'yellow',
  'orange',
  'green',
  'blue',
  'purple',
  'pink',
  'gray'
] as const
export type NoteColorId = (typeof NOTE_COLORS)[number]

export function isNoteColorId(value: unknown): value is NoteColorId {
  return typeof value === 'string' && (NOTE_COLORS as readonly string[]).includes(value)
}

export type NoteState = 'active' | 'archived' | 'trashed'

/** Portable reference to an Orca project (repository or folder). */
export interface ProjectRef {
  /** Orca project id (`project.list`), e.g. "github:owner/repo" or "repo:<uuid>". */
  id: string
  /** Display name at capture time. */
  name: string
  /** Absolute path on the capturing machine, when known. */
  path?: string
  /** Normalized Git remote URL (e.g. "github.com/owner/repo"), the portable identity. */
  remote?: string | null
  /** Orca host id when not local. */
  hostId?: string | null
}

/** Reference to an Orca workspace (worktree or folder). */
export interface WorkspaceRef {
  /** Orca workspace id (`workspace.list`). */
  id: string
  /** Display name (branch name for worktrees). */
  name: string
  branch?: string | null
  path?: string
  hostId?: string | null
  projectId?: string | null
}

export interface NoteAssociation {
  project?: ProjectRef | null
  workspace?: WorkspaceRef | null
}

export interface Note {
  v: number
  id: string
  title: string
  body: string
  color: NoteColorId
  pinned: boolean
  state: NoteState
  /** Manual ordering; sorted by (pinned desc, order asc). Renormalized per section on reorder. */
  order: number
  association: NoteAssociation
  createdAt: number
  updatedAt: number
  archivedAt?: number | null
  trashedAt?: number | null
  /** Which machine last wrote the note; tiebreak for cross-machine conflicts. */
  origin?: string
}

export const MAX_TITLE_LENGTH = 2000
export const MAX_BODY_LENGTH = 100_000

export interface NoteInput {
  title?: string
  body?: string
  color?: NoteColorId
  pinned?: boolean
  association?: NoteAssociation | null
  /** Manual order; when omitted the worker places the note at the beginning of its section. */
  order?: number
}

export interface NotePatch {
  title?: string
  body?: string
  color?: NoteColorId
  pinned?: boolean
  state?: NoteState
  association?: NoteAssociation | null
  order?: number
}

/** A deletion tombstone (deleted/<id>.json) so other machines do not resurrect a note. */
export interface Tombstone {
  v: number
  id: string
  deletedAt: number
  origin?: string
}

export interface CollectionMeta {
  v: number
  app: 'post-it'
  createdAt: number
  /** Monotonic counter used to assign note order values. */
  seq: number
}

export type StorageStatus = 'ok' | 'missing-dir' | 'error'

export interface StorageState {
  status: StorageStatus
  /** Absolute path of the authoritative notes folder. */
  dir: string
  error?: string
  /** Number of recoverable conflicts preserved in conflicts/. */
  conflicts: number
}

/** What a view needs to render associations against the local Orca environment. */
export interface ProjectInfo {
  id: string
  name: string
  kind: 'git' | 'folder'
  hostId: string | null
  path: string
  hidden?: boolean
  /** Normalized remote URL, when the worker could read it from the repo. */
  remote?: string | null
}

export interface WorkspaceInfo {
  id: string
  kind: 'worktree' | 'folder'
  name: string
  project?: string | null
  projectId?: string | null
  path: string
  branch: string | null
  hostId: string | null
  projectName?: string | null
}

export interface ContextInfo {
  /** Focused workspace, when any. */
  current: {
    workspaceId?: string
    branch: string
    displayName: string
    terminals: { id: string; title?: string }[]
  } | null
  projects: ProjectInfo[]
  workspaces: WorkspaceInfo[]
}

/** Association enriched with local resolution state. */
export interface ResolvedAssociation {
  project?: (ProjectRef & { available: boolean; resolvedId?: string }) | null
  workspace?: (WorkspaceRef & { available: boolean; resolvedId?: string }) | null
}

export interface InstalledAgent {
  id: string
  name: string
  default?: boolean
}

export interface AgentInfo {
  terminalId: string | null
  orcaSessionId?: string | null
  kind?: 'chat' | 'terminal'
  title: string | null
  agent: string | null
  state: 'working' | 'blocked' | 'waiting' | 'done'
  stateStartedAt: number
  sessionId?: string | null
  task?: { title: string } | null
}

export interface SessionInfo {
  sessionId: string
  agent: string
  title: string
  workspaceId: string | null
  branch: string | null
  createdAt: number | null
  updatedAt: number
  messageCount: number
  running: boolean
}

export type DispatchMode = 'existing-agent' | 'new-agent' | 'resume-session' | 'new-worktree'

export interface DispatchInput {
  noteId: string
  /** Outgoing prompt; defaults to the note's title+body, may be edited by the user. */
  prompt: string
  mode: DispatchMode
  workspaceId?: string
  projectId?: string
  hostId?: string | null
  terminalId?: string
  orcaSessionId?: string
  agent?: string
  model?: string
  effort?: string
  sessionId?: string
  worktreeName?: string
  baseBranch?: string
}

export interface DispatchResult {
  ok: boolean
  summary?: string
  terminalId?: string
  workspaceId?: string
  error?: string
}
