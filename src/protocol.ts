// The panel/editor <-> worker contract, declared once; both sides read it.
// 'ui/*' keys live in the plugin's own storage (machine-local view preferences).
import type {
  AgentInfo,
  ContextInfo,
  DispatchInput,
  DispatchResult,
  Note,
  NoteAssociation,
  NoteColorId,
  NoteInput,
  NotePatch,
  SessionInfo,
  StorageState,
  WorkspaceInfo
} from './types'

export const STORAGE_KEYS = {
  rev: 'notes.rev',
  filter: 'ui.filter',
  view: 'ui.view',
  boardOpen: 'ui.boardOpen'
} as const

declare module 'orca' {
  interface PluginRequests {
    /** Full notes list plus storage status; called on open and after every change event. */
    'notes.get': { output: { notes: Note[]; rev: number; storage: StorageState } }
    'note.create': { input: NoteInput; output: { note: Note } }
    'note.update': { input: { id: string; patch: NotePatch }; output: { note: Note | null } }
    /** Moves to Trash; the returned note lets the UI offer Undo. */
    'note.delete': { input: { id: string }; output: { note: Note | null } }
    /** Restores from Trash (to its previous state) or from Archive. */
    'note.restore': { input: { id: string }; output: { note: Note | null } }
    /** Permanent delete with a tombstone. */
    'note.destroy': { input: { id: string }; output: { ok: boolean } }
    'note.duplicate': { input: { id: string }; output: { note: Note | null } }
    'note.reorder': { input: { orders: Record<string, number> }; output: { ok: boolean } }
    /** Current Orca context plus the association a new note should inherit. */
    'context.get': { output: ContextInfo & { suggestedAssociation: NoteAssociation } }
    /** Agents and recent sessions of one workspace. */
    'agents.get': { input: { workspaceId: string }; output: { agents: AgentInfo[]; sessions: SessionInfo[]; workspace: WorkspaceInfo | null } }
    /** Destination precedence for a note: its worktree, else its project, else current. */
    'agent.suggest': { input: { noteId: string }; output: { workspaceId: string | null; projectId: string | null; reason: string } }
    'agent.dispatch': { input: DispatchInput; output: DispatchResult }
    /** Opens the expanded board in Orca's main editor area. */
    'board.open': { output: { opened: boolean; message?: string } }
    'storage.status': { output: { state: StorageState } }
    'storage.setDir': { input: { dir: string; create?: boolean }; output: { state: StorageState; message?: string } }
    'storage.refresh': { output: { state: StorageState; changed: boolean } }
    /** Consumed once by the panel that should focus the composer after the new-note command. */
    'ui.consumeNewNote': { output: { pending: boolean } }
  }
  interface PluginPanelEvents {
    /** Notes changed in the worker (or externally on disk); notes included when small. */
    'notes.changed': { rev: number; notes?: Note[]; storage?: StorageState }
    'context.changed': { context: ContextInfo }
    /** Posted when the new-note command fires and the panel is already open. */
    'postit.newNote': Record<string, never>
  }
}

export type { NoteColorId }
