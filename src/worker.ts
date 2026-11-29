// Post-it worker: the single authority for notes. The sidebar panel asks with
// plugin.request; every mutation goes through the store here, then is posted back.
// The worker runs as the user on the Orca host, so it owns the notes folder on disk.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import type { Disposable } from 'orca/host'
import { computeReorder, orderForNewSectionMember, sectionOf, sortNotes, buildPrompt } from './note'
import {
  AGENT_ID_PATTERN,
  CUSTOM_AGENT_ID,
  agentLabel,
  buildContext,
  dispatch as dispatchToAgent,
  discoverPluginKey,
  listAgents,
  listInstalledAgents,
  listSessions,
  openPanel,
  pluginRootDir,
  resolveProjectId,
  resolveWorkspaceId,
  suggestDestination,
  suggestedAssociation
} from './orca'
import { NoteStore } from './store'
import { STORAGE_KEYS } from './protocol'
import type {
  ContextInfo,
  DispatchInput,
  Note,
  NoteAssociation,
  StorageState,
  WorkspaceInfo
} from './types'

const DEFAULT_DIR_NAME = path.join('plugins-data', 'post-it')

/** Host answers must be JSON; strip undefined-valued keys recursively. */
function json<T>(value: T): T {
  return value === undefined ? (undefined as T) : JSON.parse(JSON.stringify(value))
}

/** The live store, so deactivate() can stop its watchers. */
let activeStore: NoteStore | null = null
/** Bumped on activate/deactivate so a stale startup cannot replace the current store. */
let generation = 0
let configuredDir = ''

function defaultRoot(): { notes: string; backups: string } {
  const userData = process.env.ORCA_USER_DATA_PATH
  const base = userData ? path.join(userData, DEFAULT_DIR_NAME) : path.join(os.homedir(), '.postit')
  return { notes: path.join(base, 'notes'), backups: path.join(base, 'backups') }
}

function expandHome(input: string): string {
  const trimmed = input.trim()
  if (trimmed === '~') return os.homedir()
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) return path.join(os.homedir(), trimmed.slice(2))
  return trimmed
}

function isAbsoluteDir(p: string): boolean {
  return path.isAbsolute(p) && !p.includes('\0')
}

export default function activate(orca: OrcaWorkerApi): void {
  const host = orca.host as unknown as Parameters<typeof buildContext>[0]
  // Sanitize every answer so undefined fields never make a response non-JSON.
  const panelsHandle = orca.panels.handle.bind(orca.panels)
  function handle(name: string, handler: (input: any, context: unknown) => unknown): Disposable {
    return panelsHandle(name as never, async (input: unknown, context: unknown) =>
      json(await handler(input, context))) as unknown as Disposable
  }
  const log = (message: string) => orca.log(message)
  const rootDir = pluginRootDir()
  const pluginKey = discoverPluginKey(rootDir)

  let pendingNewNote = false
  const inflight = new Set<string>()
  let contextCache: { at: number; value: ContextInfo } | null = null

  const machineId = () => machineIdValue
  let machineIdValue = 'unknown'

  async function readMachineId(): Promise<string> {
    try {
      const existing = await orca.storage.get('machineId')
      if (typeof existing === 'string' && existing) {
        machineIdValue = existing
        return existing
      }
      const { randomUUID } = await import('node:crypto')
      machineIdValue = randomUUID()
      await orca.storage.set('machineId', machineIdValue)
    } catch {
      machineIdValue = 'unknown'
    }
    return machineIdValue
  }

  async function currentDir(): Promise<{ dir: string; createIfMissing: boolean }> {
    try {
      const settings = await orca.settings.get('storageDir')
      const chosen = typeof settings === 'string' ? settings.trim() : ''
      if (chosen) return { dir: expandHome(chosen), createIfMissing: false }
    } catch (error) {
      log(`post-it: could not read storageDir setting: ${(error as Error).message}`)
    }
    configuredDir = ''
    return { dir: defaultRoot().notes, createIfMissing: true }
  }

  async function attachStore(dir: string, createIfMissing: boolean): Promise<NoteStore> {
    activeStore?.stopWatch()
    const { backups } = defaultRoot()
    const next = new NoteStore({
      dir,
      backupDir: backups,
      machineId: machineId(),
      createIfMissing,
      log
    })
    activeStore = next
    await next.load()
    next.startWatch((rev) => {
      void publishNotes(rev)
    })
    await orca.storage.set(STORAGE_KEYS.rev, next.revision).catch(() => {})
    return next
  }

  function storageState(): StorageState {
    // Never emit undefined fields: host answers must be JSON.
    return activeStore?.currentStatus ?? { status: 'error' as const, dir: configuredDir, error: 'store not started', conflicts: 0 }
  }

  function serializeNotes(): { notes?: Note[]; size: number } {
    const notes = activeStore ? sortNotes(activeStore.list()) : []
    const size = JSON.stringify(notes).length
    return { notes: size <= 200_000 ? notes : undefined, size }
  }

  async function publishNotes(rev: number): Promise<void> {
    const { notes } = serializeNotes()
    orca.panels.post('notes.changed', { rev, notes, storage: storageState() })
    await orca.storage.set(STORAGE_KEYS.rev, rev).catch(() => {})
  }

  async function getContext(): Promise<ContextInfo> {
    const now = Date.now()
    if (contextCache && now - contextCache.at < 2000) return contextCache.value
    const value = await buildContext(host)
    contextCache = { at: now, value }
    return value
  }

  function invalidateContext(): void {
    contextCache = null
    void getContext().then((context) =>
      orca.panels.post('context.changed', { context: { ...context, suggestedAssociation: suggestedAssociation(context) } })
    )
  }

  let startup: Promise<NoteStore | null> | null = null

  async function requireStore(): Promise<NoteStore> {
    const ready = (): NoteStore | null => (activeStore?.currentStatus.status === 'ok' ? activeStore : null)
    const current = ready()
    if (current) return current
    if (startup) await startup
    const afterStartup = ready()
    if (afterStartup) return afterStartup
    const { dir, createIfMissing } = await currentDir()
    return attachStore(dir, createIfMissing)
  }

  // ------------------------------------------------------------------ panel requests

  handle('notes.get', async () => {
    const s = await requireStore()
    await s.refreshIfChanged()
    return { notes: sortNotes(s.list()), rev: s.revision, storage: storageState() }
  })

  handle('note.create', async (input) => {
    const s = await requireStore()
    // New notes land at the beginning of their section (pinned if pinned, else others).
    const section = input?.pinned === true ? 'pinned' : 'others'
    const sectionNotes = s.list().filter((n) => n.state === 'active' && sectionOf(n) === section)
    const note = await s.create({
      title: input?.title,
      body: input?.body,
      color: input?.color,
      pinned: input?.pinned,
      association: input?.association ?? null,
      order: orderForNewSectionMember(sectionNotes)
    })
    await publishNotes(s.revision)
    return { note }
  })

  handle('note.update', async ({ id, patch }) => {
    const s = await requireStore()
    const note = await s.update(id, patch)
    await publishNotes(s.revision)
    return { note }
  })

  handle('note.delete', async ({ id }) => {
    const s = await requireStore()
    const current = s.get(id)
    if (!current) return { note: null }
    const note = await s.update(id, { state: 'trashed' })
    await publishNotes(s.revision)
    return { note }
  })

  handle('note.restore', async ({ id }) => {
    const s = await requireStore()
    const current = s.get(id)
    if (!current) return { note: null }
    // Return to the lifecycle state before trashing/archiving when practical.
    const state = current.archivedAt && current.trashedAt && current.trashedAt >= current.archivedAt ? 'archived' : 'active'
    const note = await s.update(id, { state })
    await publishNotes(s.revision)
    return { note }
  })

  handle('note.destroy', async ({ id }) => {
    const s = await requireStore()
    const ok = await s.destroy(id)
    await publishNotes(s.revision)
    return { ok }
  })

  handle('note.duplicate', async ({ id }) => {
    const s = await requireStore()
    const current = s.get(id)
    if (!current) return { note: null }
    const sectionNotes = s.list().filter((n) => n.state === 'active' && sectionOf(n) === 'others')
    const note = await s.create({
      title: current.title,
      body: current.body,
      color: current.color,
      pinned: false,
      association: current.association,
      order: orderForNewSectionMember(sectionNotes)
    })
    await publishNotes(s.revision)
    return { note }
  })

  handle('note.reorder', async ({ orders }) => {
    const s = await requireStore()
    await s.reorder(new Map(Object.entries(orders)))
    await publishNotes(s.revision)
    return { ok: true }
  })

  handle('context.get', async () => {
    const context = await getContext()
    return { ...context, suggestedAssociation: suggestedAssociation(context) }
  })

  handle('agents.get', async ({ workspaceId }) => {
    const workspaces = (await getContext()).workspaces
    const workspace = workspaces.find((w) => w.id === workspaceId) ?? null
    const [agents, sessions, installedAgents] = await Promise.all([
      listAgents(host, workspaceId, workspace?.path),
      listSessions(host, workspaceId),
      listInstalledAgents(workspace?.path)
    ])
    return { agents, sessions, installedAgents, workspace }
  })

  handle('agent.suggest', async ({ noteId }) => {
    const s = await requireStore()
    const note = s.get(noteId)
    if (!note) return { workspaceId: null, projectId: null, reason: 'note not found' }
    const ctx = await getContext()
    return suggestDestination(note, ctx)
  })

  handle('agent.dispatch', async (input: DispatchInput) => {
    const s = await requireStore()
    const note = s.get(input.noteId)
    if (!note) return { ok: false, error: 'Note not found.' }
    const key = `${input.noteId}:${input.mode}:${input.terminalId ?? input.orcaSessionId ?? input.sessionId ?? input.workspaceId ?? ''}:${input.agent ?? ''}`
    if (inflight.has(key)) return { ok: false, error: 'A send for this note is already in progress.' }
    inflight.add(key)
    try {
      const ctx = await getContext()
      const result = await dispatchToAgent(host, note, input, ctx.workspaces, ctx.projects)
      if (result.ok) {
        const title = note.title.trim() || 'Note'
        try {
          await orca.host.call('notifications.show', { title: 'Post-it', body: `${result.summary} — “${title.slice(0, 80)}”` })
        } catch {
          /* notification is best-effort */
        }
      }
      return result
    } finally {
      inflight.delete(key)
    }
  })

  handle('storage.status', async () => {
    await requireStore().catch(() => null)
    return { state: storageState() }
  })

  handle('storage.setDir', async ({ dir, create }) => {
    const raw = String(dir ?? '').trim()
    const useDefault = raw === ''
    const target = useDefault ? defaultRoot().notes : expandHome(raw)
    if (!isAbsoluteDir(target)) {
      return { state: storageState(), message: 'Enter an absolute folder path (e.g. /Users/you/Drive/Post-it).' }
    }
    let exists = false
    try {
      exists = fs.statSync(target).isDirectory()
    } catch {
      exists = false
    }
    if (!exists) {
      if (!create && !useDefault) {
        return { state: { status: 'missing-dir' as const, dir: target, error: `Folder does not exist: ${target}`, conflicts: 0 }, message: `Folder does not exist: ${target}. Create it first, or choose "create".` }
      }
      try {
        fs.mkdirSync(target, { recursive: true })
      } catch (error) {
        return { state: { status: 'error' as const, dir: target, error: (error as Error).message, conflicts: 0 }, message: `Could not create ${target}: ${(error as Error).message}` }
      }
    }
    const previous = activeStore
    const resolvedPrev = previous ? path.resolve(previous.dir) : ''
    const resolvedTarget = path.resolve(target)
    const sameDir = Boolean(previous && resolvedPrev === resolvedTarget)
    const nestedInPrev = Boolean(previous && resolvedTarget.startsWith(`${resolvedPrev}${path.sep}`))
    const hadNotes = previous !== null && previous.currentStatus.status === 'ok' && previous.list().length > 0
    // Migrate: copy the current collection into an empty target folder (never into itself/child).
    if (hadNotes && previous && !sameDir && !nestedInPrev) {
      const targetNotes = path.join(target, 'notes')
      let empty = true
      try {
        empty = fs.readdirSync(targetNotes).filter((n) => n.endsWith('.json')).length === 0
      } catch {
        empty = true
      }
      if (empty) {
        try {
          fs.cpSync(previous.dir, target, { recursive: true })
        } catch (error) {
          return { state: storageState(), message: `Could not copy notes to ${target}: ${(error as Error).message}` }
        }
      }
    }
    await orca.settings.set('storageDir', useDefault ? '' : target).catch(() => {})
    configuredDir = useDefault ? '' : target
    await attachStore(target, true)
    await publishNotes(activeStore!.revision)
    return { state: storageState(), message: useDefault ? `Using default notes folder: ${target}` : `Notes folder set to ${target}` }
  })

  handle('storage.refresh', async () => {
    const s = await requireStore()
    const result = await s.refresh()
    await publishNotes(s.revision)
    return { state: storageState(), changed: result.changed }
  })

  handle('ui.consumeNewNote', async () => {
    const pending = pendingNewNote
    pendingNewNote = false
    return { pending }
  })

  // ------------------------------------------------------------------ events

  orca.events.on('workspace.created', () => invalidateContext())
  orca.events.on('workspace.removed', () => invalidateContext())
  orca.events.on('workspace.changed', () => invalidateContext())
  orca.events.on('agent.status.changed', () => {
    invalidateContext()
  })

  // ------------------------------------------------------------------ commands

  orca.commands.register('postit.open', async () => {
    const result = await openPanel(host, pluginKey)
    return result.message ?? (result.opened ? 'Opened Post-it.' : 'Could not open Post-it.')
  })

  orca.commands.register('postit.newNote', async () => {
    pendingNewNote = true
    orca.panels.post('postit.newNote', {})
    const result = await openPanel(host, pluginKey)
    return result.message ?? 'New note ready in Post-it.'
  })

  // ------------------------------------------------------------------ lifecycle

  const myGen = ++generation
  startup = (async () => {
    await readMachineId()
    const { dir, createIfMissing } = await currentDir()
    if (myGen !== generation) return null
    configuredDir = dir
    const attached = await attachStore(dir, createIfMissing)
    if (myGen === generation) {
      log(`post-it: worker ready; notes folder ${attached.dir} (${attached.currentStatus.status})`)
    }
    return attached
  })().catch((error) => {
    log(`post-it: startup failed: ${(error as Error).message}`)
    return null
  })
}

export function deactivate(): void {
  // The store flushes on every write; stop disk watching so the process can exit.
  generation += 1
  activeStore?.stopWatch()
  activeStore = null
}

// Re-exports for tests.
export { buildPrompt, computeReorder, sectionOf, agentLabel, AGENT_ID_PATTERN, CUSTOM_AGENT_ID, resolveProjectId, resolveWorkspaceId }
export type { NoteAssociation, WorkspaceInfo }
