// Post-it UI in Orca's right-sidebar panel. Every read/write goes through the worker;
// state stays in sync through plugin events and the shared storage rev key.

import type { PluginRequestInput, PluginRequestOutput, PluginRequests } from 'orca'
import {
  buildPrompt,
  computeReorder,
  isEmptyNote,
  orderForNewSectionMember,
  sectionOf,
  type BoardFilter
} from '../src/note'
import { STORAGE_KEYS } from '../src/protocol'
import type {
  AgentInfo,
  InstalledAgent,
  NoteColorId,
  ContextInfo,
  DispatchMode,
  Note,
  NoteAssociation,
  SessionInfo,
  StorageState
} from '../src/types'
import { orca } from './frame'
import { icon } from './icons'
import * as R from './render'
import { css } from './styles'

type View = 'panel'
type ViewMode = 'notes' | 'archive' | 'trash'

interface ComposerState {
  open: boolean
  title: string
  body: string
  color: NoteColorId
  noteId: string | null
  association: NoteAssociation | null
  createdHere: boolean
}

interface SendState {
  noteId: string
  projectId: string
  workspaceId: string
  newWorktree: boolean
  worktreeName: string
  mode: 'existing' | 'new' | 'resume'
  terminalId: string | null
  orcaSessionId: string | null
  selectedAgentName: string | null
  agent: string
  customAgent: string
  model: string
  effort: string
  sessionId: string | null
  prompt: string
  agents: AgentInfo[]
  sessions: SessionInfo[]
  installedAgents: InstalledAgent[]
  busy: boolean
  error: string
}

interface State {
  view: View
  notes: Note[]
  rev: number
  storage: StorageState | null
  context: (ContextInfo & { suggestedAssociation?: NoteAssociation }) | null
  filter: BoardFilter
  viewMode: ViewMode
  query: string
  layout: 'cards' | 'list'
  composer: ComposerState
  editorId: string | null
  send: SendState | null
  assocId: string | null
  storageDlg: boolean
  pop: { kind: 'color' | 'menu'; id: string; x: number; y: number } | null
}

let S: State
let els: {
  app: HTMLElement
  header: HTMLElement
  subhead: HTMLElement
  composer: HTMLElement
  board: HTMLElement
  toastZone: HTMLElement
  popZone: HTMLElement
  dlgZone: HTMLElement
}

// ------------------------------------------------------------------ helpers

async function req<K extends keyof PluginRequests>(
  name: K,
  input?: PluginRequestInput<K>
): Promise<PluginRequestOutput<K>> {
  try {
    const request = orca.plugin.request as (name: string, input?: unknown) => Promise<unknown>
    const clean = input === undefined ? undefined : JSON.parse(JSON.stringify(input))
    const value = clean === undefined ? await request(name) : await request(name, clean)
    return value as PluginRequestOutput<K>
  } catch (error) {
    const err = error as Error & { code?: string }
    toast(`Something went wrong: ${err.message}`, 'error')
    throw error
  }
}

let toastTimer: ReturnType<typeof setTimeout> | null = null
function toast(message: string, kind: 'ok' | 'error' = 'ok', action?: { label: string; run: () => void }): void {
  els.toastZone.innerHTML = ''
  const el = document.createElement('div')
  el.className = `pi-toast${kind === 'error' ? ' error' : ''}`
  el.setAttribute('role', 'status')
  const span = document.createElement('span')
  span.textContent = message
  el.append(span)
  if (action) {
    const btn = document.createElement('button')
    btn.textContent = action.label
    btn.addEventListener('click', () => {
      el.remove()
      action.run()
    })
    el.append(btn)
  }
  els.toastZone.append(el)
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.remove(), action ? 6000 : 3500)
}

function note(id: string): Note | undefined {
  return S.notes.find((n) => n.id === id)
}

function currentProject(): { id: string; remote?: string | null; path?: string } | null {
  const ws = S.context?.current?.workspaceId
  const workspace = S.context?.workspaces.find((w) => w.id === ws)
  const pid = workspace?.projectId ?? null
  const project = pid ? S.context?.projects.find((p) => p.id === pid) : null
  if (!project) return null
  return { id: project.id, remote: project.remote, path: project.path }
}

function resolveAssoc(n: Note): { projectAvailable: boolean; workspaceAvailable: boolean } {
  const projects = S.context?.projects ?? []
  const workspaces = S.context?.workspaces ?? []
  const p = n.association?.project
  const w = n.association?.workspace
  return {
    projectAvailable: !p || projects.some((x) => x.id === p.id || (p.remote && x.remote === p.remote) || (p.path && x.path === p.path)),
    workspaceAvailable: !w || workspaces.some((x) => x.id === w.id || (w.path && x.path === w.path))
  }
}

function renderCtx(): R.RenderCtx {
  let notes = 0
  let archive = 0
  let trash = 0
  for (const n of S.notes) {
    if (n.state === 'active') notes += 1
    else if (n.state === 'archived') archive += 1
    else if (n.state === 'trashed') trash += 1
  }
  return {
    view: S.view,
    viewMode: S.viewMode,
    filter: S.filter,
    query: S.query,
    layout: S.layout,
    context: S.context,
    storage: S.storage,
    searching: S.query.trim() !== '' || S.viewMode !== 'notes',
    currentProject: currentProject(),
    counts: { notes, archive, trash }
  }
}

// ------------------------------------------------------------------ rendering

function renderAll(): void {
  renderHeader()
  renderSubhead()
  renderComposer()
  renderBoard()
}

function renderHeader(): void {
  els.header.innerHTML = R.headerHtml(renderCtx())
}

function renderSubhead(): void {
  els.subhead.innerHTML = R.subheadHtml(renderCtx())
}

function assocSummary(assoc: NoteAssociation | null | undefined): string | null {
  if (!assoc) return null
  if (assoc.workspace) return `${assoc.project?.name ?? ''} / ${assoc.workspace.name}`.replace(/^ \/ /, '')
  if (assoc.project) return assoc.project.name
  return null
}

function autoGrow(ta: HTMLTextAreaElement): void {
  ta.style.height = 'auto'
  ta.style.height = `${Math.max(44, ta.scrollHeight)}px`
}

function renderComposer(): void {
  const suggested = S.context?.suggestedAssociation ?? null
  const assoc = S.composer.open ? S.composer.association : (S.filter === 'none' ? null : suggested)
  const label = assocSummary(assoc)
  const suggestedLabel = assocSummary(suggested)
  els.composer.innerHTML = R.composerHtml(
    S.composer.open,
    { title: S.composer.title, body: S.composer.body, color: S.composer.color },
    label,
    suggestedLabel
  )
  if (S.composer.open) {
    const body = els.composer.querySelector<HTMLTextAreaElement>('textarea.pi-body')
    if (body) {
      body.value = S.composer.body
      autoGrow(body)
      body.focus()
      body.setSelectionRange(body.value.length, body.value.length)
    }
  }
}

function updateComposerAssocDom(): void {
  const slot = els.composer.querySelector('[data-composer-assoc]')
  if (!slot) return
  const html = R.composerAssocHtml(assocSummary(S.composer.association), assocSummary(S.context?.suggestedAssociation))
  const tmp = document.createElement('div')
  tmp.innerHTML = html
  if (tmp.firstElementChild) slot.replaceWith(tmp.firstElementChild)
}

function renderBoard(): void {
  els.board.innerHTML = R.boardHtml(S.notes, renderCtx(), resolveAssoc)
}

function renderPop(): void {
  els.popZone.innerHTML = ''
  if (!S.pop) return
  const { kind, id, x, y } = S.pop
  const n = note(id)
  if (!n) return
  const pop = document.createElement('div')
  if (kind === 'color') {
    pop.innerHTML = R.swatchesHtml(n.color, id)
    pop.className = 'pi-pop'
    pop.style.left = `${Math.min(x, window.innerWidth - 210)}px`
    pop.style.top = `${Math.min(y, window.innerHeight - 120)}px`
  } else {
    pop.className = 'pi-pop'
    pop.style.left = `${Math.min(x, window.innerWidth - 220)}px`
    pop.style.top = `${Math.min(y, window.innerHeight - 260)}px`
    pop.innerHTML = R.menuHtml(n, renderCtx())
  }
  els.popZone.append(pop)
}

// ------------------------------------------------------------------ dialogs

function openDialog(html: string): HTMLDialogElement {
  closeDialogs()
  const dlg = document.createElement('dialog')
  dlg.className = 'pi-dlg'
  dlg.innerHTML = `<div class="pi-dlg-inner">${html}</div>`
  els.dlgZone.append(dlg)
  dlg.showModal()
  return dlg
}

function closeDialogs(): void {
  // Clears the dialog DOM only; the state fields are reset by the explicit close paths.
  els.dlgZone.innerHTML = ''
}

function closePop(): void {
  if (!S.pop) return
  S.pop = null
  renderPop()
}

function flushEditorDraft(): void {
  if (!editorTimer) return
  clearTimeout(editorTimer)
  editorTimer = null
  const n = S.editorId ? note(S.editorId) : undefined
  if (n) void req('note.update', { id: n.id, patch: { title: n.title, body: n.body } })
}

function dismissDialogs(): void {
  flushEditorDraft()
  S.editorId = null
  S.send = null
  S.assocId = null
  S.storageDlg = false
  closeDialogs()
}

function editorHtml(n: Note): string {
  const archived = n.state === 'archived'
  const trashed = n.state === 'trashed'
  return `${n.color !== 'default' ? `<div class="pi-dlg-accent" data-color="${R.esc(n.color)}"></div>` : ''}
  <div class="pi-dlg-head"><h2>${icon('edit', 15)} Edit note</h2><button class="pi-iconbtn" data-act="dlg-close" aria-label="Close">${icon('close', 15)}</button></div>
  <div class="pi-dlg-body">
    <input class="pi-title" data-field="title" placeholder="Title" aria-label="Note title" value="${R.esc(n.title)}">
    <textarea class="pi-body" data-field="body" placeholder="Take a note..." aria-label="Note body">${R.esc(n.body)}</textarea>
    <div class="pi-meta-box">
      <div class="pi-meta-row">
        <span class="pi-meta-label">Color</span>
        ${R.swatchesHtml(n.color, n.id)}
      </div>
      <div class="pi-meta-row">
        <span class="pi-meta-label">Project / worktree</span>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          ${R.chipHtml(n.association, resolveAssoc(n)) || '<span class="pi-hint" style="margin:0">No project</span>'}
          <button class="pi-btn secondary" data-act="assoc" data-id="${R.esc(n.id)}" style="padding:3px 9px;font-size:11.5px">Change…</button>
        </div>
      </div>
    </div>
  </div>
  <div class="pi-dlg-foot">
    <button class="pi-btn secondary" data-act="send" data-id="${R.esc(n.id)}">${icon('send', 13)} Send to agent</button>
    <span class="spacer"></span>
    ${trashed ? `<button class="pi-btn" data-act="restore" data-id="${R.esc(n.id)}">Restore</button><button class="pi-btn danger" data-act="destroy" data-id="${R.esc(n.id)}">Delete forever</button>` : archived ? `<button class="pi-btn" data-act="unarchive" data-id="${R.esc(n.id)}">Unarchive</button>` : `<button class="pi-btn" data-act="archive" data-id="${R.esc(n.id)}">Archive</button>`}
    <button class="pi-btn danger" data-act="delete" data-id="${R.esc(n.id)}">Delete</button>
    <button class="pi-btn primary" data-act="dlg-close">Done</button>
  </div>`
}

function renderEditor(): void {
  const n = S.editorId ? note(S.editorId) : undefined
  if (!n) return
  const focused = document.activeElement
  const dlg = els.dlgZone.querySelector('dialog')
  if (!dlg) {
    openDialog(editorHtml(n))
    return
  }
  // Refresh fields only when the person is not typing in them.
  const title = dlg.querySelector<HTMLInputElement>('input.pi-title')
  const body = dlg.querySelector<HTMLTextAreaElement>('textarea.pi-body')
  if (title && focused !== title) title.value = n.title
  if (body && focused !== body) body.value = n.body
  dlg.querySelectorAll<HTMLElement>('.pi-swatch').forEach((sw) => {
    sw.setAttribute('aria-checked', String(sw.dataset.color === n.color))
  })
  const inner = dlg.querySelector('.pi-dlg-inner')
  const existingAccent = dlg.querySelector<HTMLElement>('.pi-dlg-accent')
  if (n.color === 'default') {
    existingAccent?.remove()
  } else if (existingAccent) {
    existingAccent.dataset.color = n.color
  } else if (inner) {
    const accent = document.createElement('div')
    accent.className = 'pi-dlg-accent'
    accent.dataset.color = n.color
    inner.prepend(accent)
  }
}

const COMPOSER_ASSOC_ID = '__composer__'

function assocDialogHtml(targetId: string, projectId: string, workspaceId: string): string {
  const projects = S.context?.projects ?? []
  const workspaces = S.context?.workspaces ?? []
  const projectOptions = [`<option value="">No project</option>`].concat(
    projects.map((p) => `<option value="${R.esc(p.id)}"${p.id === projectId ? ' selected' : ''}>${R.esc(p.name)}${p.kind === 'folder' ? ' (folder)' : ''}</option>`)
  )
  const wsOptions = [`<option value="">Project only (no worktree)</option>`].concat(
    workspaces.filter((w) => w.projectId === projectId).map((w) => `<option value="${R.esc(w.id)}"${w.id === workspaceId ? ' selected' : ''}>${R.esc(w.projectName ? `${w.projectName} / ${w.name}` : w.name)}${w.branch ? ` (${R.esc(w.branch)})` : ''}</option>`)
  )
  return `<div class="pi-dlg-head"><h2>${icon('branch', 15)} Project / worktree</h2><button class="pi-iconbtn" data-act="dlg-close" aria-label="Close">${icon('close', 15)}</button></div>
  <div class="pi-dlg-body">
    <div class="pi-field"><label for="assoc-project">Project</label><select id="assoc-project" data-assoc="project">${projectOptions.join('')}</select></div>
    <div class="pi-field"><label for="assoc-workspace">Worktree</label><select id="assoc-workspace" data-assoc="workspace" ${projectId ? '' : 'disabled'}>${wsOptions.join('')}</select></div>
    <p class="pi-hint">Notes keep their association even if the project or worktree is later removed; you can reassign or clear it here.</p>
  </div>
  <div class="pi-dlg-foot"><span class="spacer"></span>
    <button class="pi-btn" data-act="dlg-close">Cancel</button>
    <button class="pi-btn primary" data-act="assoc-save" data-id="${R.esc(targetId)}">Save</button>
  </div>`
}

function renderAssoc(overrideProjectId?: string): void {
  if (!S.assocId) return
  const assoc =
    S.assocId === COMPOSER_ASSOC_ID
      ? S.composer.association
      : note(S.assocId)?.association
  if (S.assocId !== COMPOSER_ASSOC_ID && !note(S.assocId)) return
  const projects = S.context?.projects ?? []
  const projectId =
    overrideProjectId !== undefined
      ? overrideProjectId
      : assoc?.project?.id && projects.some((p) => p.id === assoc?.project?.id)
        ? assoc.project.id
        : (assoc?.project?.remote && projects.find((p) => p.remote === assoc?.project?.remote)?.id) ?? ''
  const workspaceId = overrideProjectId !== undefined ? '' : (assoc?.workspace?.id ?? '')
  openDialog(assocDialogHtml(S.assocId, projectId, workspaceId))
}

// ------------------------------------------------------------------ send dialog

const EFFORT_LEVELS: readonly { id: string; label: string }[] = [
  { id: '', label: 'Default' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'xhigh', label: 'XHigh' },
  { id: 'max', label: 'Max' }
]

function pickDefaultAgent(installed: InstalledAgent[], current?: string): string {
  if (current && (current === '__custom__' || installed.some((a) => a.id === current))) return current
  const def = installed.find((a) => a.default) ?? installed[0]
  return def?.id ?? '__custom__'
}

function firstTargetableAgent(agents: AgentInfo[]): AgentInfo | null {
  return agents.find((a) => Boolean(a.terminalId || a.orcaSessionId)) ?? null
}

async function openSend(noteId: string): Promise<void> {
  const n = note(noteId)
  if (!n) return
  const [ctx, suggest] = await Promise.all([req('context.get'), req('agent.suggest', { noteId })])
  S.context = ctx
  let projectId = suggest.projectId ?? ''
  let workspaceId = suggest.workspaceId ?? ''
  if (!workspaceId) {
    const first = ctx.workspaces.find((w) => (!w.hostId || w.hostId === 'local'))
    if (first) {
      workspaceId = first.id
      projectId = first.projectId ?? projectId
    }
  }
  const agentsRes = workspaceId ? await req('agents.get', { workspaceId }).catch(() => null) : null
  const agents = agentsRes?.agents ?? []
  const installedAgents = agentsRes?.installedAgents ?? []
  const firstTarget = firstTargetableAgent(agents)
  S.send = {
    noteId,
    projectId,
    workspaceId,
    newWorktree: false,
    worktreeName: '',
    mode: firstTarget ? 'existing' : 'new',
    terminalId: firstTarget?.terminalId ?? null,
    orcaSessionId: firstTarget?.terminalId ? null : (firstTarget?.orcaSessionId ?? null),
    selectedAgentName: firstTarget?.agent ?? null,
    agent: pickDefaultAgent(installedAgents),
    customAgent: '',
    model: '',
    effort: '',
    sessionId: agentsRes?.sessions?.[0]?.sessionId ?? null,
    prompt: buildPrompt(n),
    agents,
    sessions: agentsRes?.sessions ?? [],
    installedAgents,
    busy: false,
    error: suggest.reason.includes('unavailable') ? `The note's worktree is unavailable — choose a replacement destination.` : ''
  }
  renderSend()
}

function sendDialogHtml(): string {
  const s = S.send!
  const n = note(s.noteId)
  if (!n) return ''
  const ctx = S.context
  const projects = ctx?.projects ?? []
  const workspaces = ctx?.workspaces ?? []
  const wsOfProject = workspaces.filter((w) => w.projectId === s.projectId)
  const projectOptions = ['<option value="">No project</option>'].concat(
    projects.map((p) => `<option value="${R.esc(p.id)}"${p.id === s.projectId ? ' selected' : ''}>${R.esc(p.name)}</option>`)
  )
  const wsOptions = ['<option value="">Choose a worktree…</option>'].concat(
    wsOfProject.map((w) => `<option value="${R.esc(w.id)}"${w.id === s.workspaceId ? ' selected' : ''}>${R.esc(w.name)}${w.branch ? ` (${R.esc(w.branch)})` : ''}</option>`)
  )
  const agentOptions = s.installedAgents
    .map((a) => `<option value="${R.esc(a.id)}"${a.id === s.agent ? ' selected' : ''}>${R.esc(a.name)}${a.default ? ' (default)' : ''}</option>`)
    .join('')
  const stateBadge = (a: AgentInfo) =>
    `<span class="pi-badge ${a.state === 'working' ? 'working' : a.state === 'blocked' ? 'blocked' : 'ok'}">${a.state}</span>`
  const agentRows = s.agents.length
    ? s.agents.map((a) => {
        const canTarget = Boolean(a.terminalId || a.orcaSessionId)
        const selected =
          canTarget &&
          s.mode === 'existing' &&
          ((Boolean(a.terminalId) && s.terminalId === a.terminalId) ||
            (!a.terminalId && Boolean(a.orcaSessionId) && s.orcaSessionId === a.orcaSessionId))
        const kindLabel = a.kind === 'chat' || (!a.terminalId && a.orcaSessionId) ? 'chat' : a.terminalId ? 'terminal' : 'no active session'
        const attrs = canTarget
          ? ` data-act="send-pick-agent"${a.terminalId ? ` data-terminal="${R.esc(a.terminalId)}"` : ''}${a.orcaSessionId ? ` data-orca-session="${R.esc(a.orcaSessionId)}"` : ''} data-agent-name="${R.esc(a.agent ?? '')}" role="radio" aria-checked="${selected}" tabindex="0"`
          : ' aria-disabled="true"'
        return `<div class="pi-radio-row${selected ? ' selected' : ''}${canTarget ? '' : ' disabled'}"${attrs}>
          <span class="pi-radio-dot" aria-hidden="true"></span>
          ${icon('bot', 15)}
          <div class="pi-radio-main"><div class="pi-radio-title">${R.esc(a.title ?? a.agent ?? 'Agent')}${a.task?.title ? ` — ${R.esc(a.task.title)}` : ''}</div>
          <div class="pi-radio-sub">${R.esc(a.agent ?? 'agent')} · ${kindLabel}</div></div>
          ${stateBadge(a)}
        </div>`
      }).join('')
    : `<div class="pi-mode-empty"><span>No agent is running in this worktree.</span><button type="button" class="pi-btn secondary" data-act="send-mode" data-mode="new" style="padding:3px 9px;font-size:11.5px">Start new</button></div>`
  const sessionRows = s.sessions.length
    ? `<select data-send="session" aria-label="Session to resume">${s.sessions.map((x) => `<option value="${R.esc(x.sessionId)}"${x.sessionId === s.sessionId ? ' selected' : ''}>${R.esc(x.title || x.sessionId.slice(0, 8))} — ${R.esc(x.agent)}${x.running ? ' (running)' : ''}</option>`).join('')}</select>`
    : '<div class="pi-mode-empty"><span>No recent sessions in this worktree.</span></div>'
  const newAgentPanel = `<div class="pi-launch-row">
      <select data-send="agent" aria-label="Agent">${agentOptions}<option value="__custom__"${s.agent === '__custom__' ? ' selected' : ''}>Custom…</option></select>
      ${s.agent === '__custom__' ? `<input type="text" data-send="custom-agent" placeholder="agent id, e.g. claude" value="${R.esc(s.customAgent)}">` : ''}
    </div>
    <input type="text" data-send="model" placeholder="Model (optional — defaults to Orca settings)" value="${R.esc(s.model)}">
    <div class="pi-effort-bar">
      <span class="pi-effort-label">Effort</span>
      <div class="pi-effort-pills" role="radiogroup" aria-label="Reasoning effort">
        ${EFFORT_LEVELS.map((e) => `<button type="button" class="pi-effort-pill${s.effort === e.id ? ' selected' : ''}" data-act="send-effort" data-effort="${e.id}" role="radio" aria-checked="${s.effort === e.id}">${e.label}</button>`).join('')}
      </div>
    </div>`
  const modePanel = s.newWorktree
    ? newAgentPanel
    : s.mode === 'existing'
      ? agentRows
      : s.mode === 'new'
        ? newAgentPanel
        : sessionRows
  return `${n.color !== 'default' ? `<div class="pi-dlg-accent" data-color="${R.esc(n.color)}"></div>` : ''}
  <div class="pi-dlg-head"><h2>${icon('send', 15)} Send to agent</h2><button class="pi-iconbtn" data-act="dlg-close" aria-label="Close">${icon('close', 15)}</button></div>
  <div class="pi-dlg-body">
    <div class="pi-note-preview" data-color="${R.esc(n.color)}">${n.title ? `<div class="pi-note-preview-title">${R.esc(n.title)}</div>` : ''}${n.body ? `<div class="pi-note-preview-body">${R.esc(n.body)}</div>` : ''}</div>
    <div class="pi-field-grid">
      <div class="pi-field"><label>Project</label><select data-send="project">${projectOptions}</select></div>
      <div class="pi-field"><label>Worktree</label><select data-send="workspace" ${s.newWorktree ? 'disabled' : ''}>${wsOptions}</select></div>
    </div>
    <div class="pi-field">
      <label class="pi-toggle-row">
        <input type="checkbox" data-send="newworktree" ${s.newWorktree ? 'checked' : ''}>
        <span>Create a new worktree in this project</span>
      </label>
      ${s.newWorktree ? `<input type="text" data-send="worktree-name" placeholder="Worktree name (optional)" value="${R.esc(s.worktreeName)}" style="margin-top:8px">` : ''}
    </div>
    <div class="pi-field">
      <div class="pi-field-label">Agent</div>
      ${s.newWorktree ? '' : `<div class="pi-mode-tabs" role="radiogroup" aria-label="Agent dispatch mode">
        <button type="button" class="pi-mode-tab${s.mode === 'existing' ? ' selected' : ''}" data-act="send-mode" data-mode="existing" role="radio" aria-checked="${s.mode === 'existing'}">${icon('bot', 13)} Existing${s.agents.length ? ` (${s.agents.length})` : ''}</button>
        <button type="button" class="pi-mode-tab${s.mode === 'new' ? ' selected' : ''}" data-act="send-mode" data-mode="new" role="radio" aria-checked="${s.mode === 'new'}">${icon('plus', 13)} New agent</button>
        <button type="button" class="pi-mode-tab${s.mode === 'resume' ? ' selected' : ''}" data-act="send-mode" data-mode="resume" role="radio" aria-checked="${s.mode === 'resume'}">${icon('refresh', 13)} Resume</button>
      </div>`}
      <div class="pi-mode-panel">${modePanel}</div>
    </div>
    <div class="pi-field"><label>Prompt sent to the agent</label><textarea class="pi-body" data-send="prompt" rows="4">${R.esc(s.prompt)}</textarea></div>
    ${s.error ? `<p class="pi-error-text">${R.esc(s.error)}</p>` : ''}
  </div>
  <div class="pi-dlg-foot"><span class="spacer"></span>
    <button class="pi-btn" data-act="dlg-close">Cancel</button>
    <button class="pi-btn primary" data-act="send-run" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Sending…' : `${icon('send', 13)} Send`}</button>
  </div>`
}

function renderSend(): void {
  if (!S.send) return
  openDialog(sendDialogHtml())
}

async function refreshSendAgents(): Promise<void> {
  const s = S.send
  if (!s || !s.workspaceId) return
  const res = await req('agents.get', { workspaceId: s.workspaceId }).catch(() => null)
  if (res) {
    s.agents = res.agents
    s.sessions = res.sessions
    if (res.installedAgents) {
      s.installedAgents = res.installedAgents
      s.agent = pickDefaultAgent(s.installedAgents, s.agent)
    }
    const stillValid =
      (s.terminalId && s.agents.some((a) => a.terminalId === s.terminalId)) ||
      (s.orcaSessionId && s.agents.some((a) => a.orcaSessionId === s.orcaSessionId))
    if (!stillValid) {
      const first = firstTargetableAgent(s.agents)
      s.terminalId = first?.terminalId ?? null
      s.orcaSessionId = first?.terminalId ? null : (first?.orcaSessionId ?? null)
      s.selectedAgentName = first?.agent ?? null
    }
    renderSend()
  }
}

async function runSend(): Promise<void> {
  const s = S.send
  if (!s || s.busy) return
  const n = note(s.noteId)
  if (!n) return
  let mode: DispatchMode
  if (s.newWorktree) mode = 'new-worktree'
  else if (s.mode === 'existing') mode = 'existing-agent'
  else if (s.mode === 'resume') mode = 'resume-session'
  else mode = 'new-agent'
  const selectedSession = mode === 'resume-session' ? s.sessions.find((x) => x.sessionId === s.sessionId) : undefined
  const agentId = mode === 'resume-session' ? (selectedSession?.agent ?? '') : s.agent === '__custom__' ? s.customAgent.trim() : s.agent
  if ((mode === 'new-agent' || mode === 'new-worktree' || mode === 'resume-session') && !agentId) {
    s.error = 'Choose an agent type.'
    renderSend()
    return
  }
  if (mode === 'existing-agent' && !s.terminalId && !s.orcaSessionId) {
    s.error = 'Choose an existing agent, or start a new one.'
    renderSend()
    return
  }
  if (mode === 'new-worktree' && !s.projectId) {
    s.error = 'Choose a project for the new worktree.'
    renderSend()
    return
  }
  if (mode === 'resume-session' && !s.sessionId) {
    s.error = 'Choose a session to resume.'
    renderSend()
    return
  }
  const model = s.model.trim()
  const effort = s.effort.trim()
  if ((mode === 'new-agent' || mode === 'new-worktree') && effort && !model) {
    s.error = 'Enter a model ID to set reasoning effort.'
    renderSend()
    return
  }
  s.busy = true
  s.error = ''
  renderSend()
  try {
    const result = await req('agent.dispatch', {
      noteId: s.noteId,
      prompt: s.prompt,
      mode,
      workspaceId: s.newWorktree ? undefined : s.workspaceId,
      projectId: s.projectId || undefined,
      terminalId: mode === 'existing-agent' ? s.terminalId ?? undefined : undefined,
      orcaSessionId: mode === 'existing-agent' ? s.orcaSessionId ?? undefined : undefined,
      agent: mode === 'existing-agent' ? (s.selectedAgentName ?? undefined) : (agentId || undefined),
      model: (mode === 'new-agent' || mode === 'new-worktree') && model ? model : undefined,
      effort: (mode === 'new-agent' || mode === 'new-worktree') && effort ? effort : undefined,
      sessionId: mode === 'resume-session' ? s.sessionId ?? undefined : undefined,
      worktreeName: s.newWorktree ? s.worktreeName : undefined
    })
    if (result?.ok) {
      dismissDialogs()
      toast(result.summary ?? 'Sent to agent')
    } else {
      s.busy = false
      s.error = result?.error ?? 'Dispatch failed.'
      renderSend()
    }
  } catch {
    s.busy = false
    s.error = 'Dispatch failed.'
    renderSend()
  }
}

// ------------------------------------------------------------------ storage dialog

function storageDialogHtml(): string {
  const st = S.storage
  const status = st?.status ?? 'error'
  return `<div class="pi-dlg-head"><h2>${icon('folder', 15)} Notes folder</h2><button class="pi-iconbtn" data-act="dlg-close" aria-label="Close">${icon('close', 15)}</button></div>
  <div class="pi-dlg-body">
    <p class="pi-hint" style="margin-top:0">Notes are stored as one JSON file per note in this folder. Point it at a folder managed by a sync provider (iCloud Drive, Google Drive, Dropbox, Syncthing…) to use the same notes on several machines. Post-it never talks to the provider.</p>
    <div class="pi-field"><label>Current folder</label><input type="text" readonly value="${R.esc(st?.dir ?? '')}"></div>
    <p class="pi-hint">Status: <strong>${R.esc(status)}</strong>${st?.error ? ` — ${R.esc(st.error)}` : ''}${st && st.conflicts > 0 ? ` · ${st.conflicts} preserved conflict(s) in conflicts/` : ''}</p>
    <div class="pi-field"><label for="storage-dir">New folder (absolute path)</label><input id="storage-dir" type="text" placeholder="/Users/you/Drive/Post-it" value=""></div>
    <p class="pi-hint" id="storage-msg"></p>
  </div>
  <div class="pi-dlg-foot">
    <button class="pi-btn" data-act="storage-refresh">Refresh from disk</button>
    <span class="spacer"></span>
    <button class="pi-btn" data-act="storage-default">Use default</button>
    <button class="pi-btn" data-act="storage-set">Use this folder</button>
    <button class="pi-btn primary" data-act="storage-set-create">Create &amp; use folder</button>
  </div>`
}

function renderStorage(): void {
  openDialog(storageDialogHtml())
}

async function setStorageDir(dir: string, create: boolean): Promise<void> {
  const res = await req('storage.setDir', { dir, create })
  S.storage = res?.state ?? S.storage
  renderHeader()
  if (S.storageDlg) {
    renderStorage()
    const msg = els.dlgZone.querySelector('#storage-msg')
    if (msg) msg.textContent = res?.message ?? ''
  }
}

// ------------------------------------------------------------------ actions

async function doPin(id: string): Promise<void> {
  const n = note(id)
  if (!n) return
  const targetSection = n.pinned ? 'others' : 'pinned'
  const sectionNotes = S.notes.filter((x) => x.state === 'active' && sectionOf(x) === targetSection)
  const order = orderForNewSectionMember(sectionNotes)
  const res = await req('note.update', { id, patch: { pinned: !n.pinned, order } })
  if (res?.note) upsertLocal(res.note)
}

async function doArchive(id: string): Promise<void> {
  const res = await req('note.update', { id, patch: { state: 'archived' } })
  if (res?.note) {
    if (S.editorId === id) dismissDialogs()
    upsertLocal(res.note)
  }
}

async function doUnarchive(id: string): Promise<void> {
  const res = await req('note.update', { id, patch: { state: 'active' } })
  if (res?.note) {
    if (S.editorId === id) dismissDialogs()
    upsertLocal(res.note)
  }
}

async function doDelete(id: string): Promise<void> {
  const res = await req('note.delete', { id })
  const n = res?.note
  if (n) {
    if (S.editorId === id) dismissDialogs()
    upsertLocal(n)
    toast('Moved to Trash', 'ok', { label: 'Undo', run: () => void req('note.restore', { id }) })
  }
}

async function doRestore(id: string): Promise<void> {
  const res = await req('note.restore', { id })
  if (res?.note) {
    if (S.editorId === id) dismissDialogs()
    upsertLocal(res.note)
  }
}

async function doDestroy(id: string): Promise<void> {
  dismissDialogs()
  const dlg = openDialog(`<div class="pi-dlg-head"><h2>Delete forever?</h2></div>
    <div class="pi-dlg-body"><p>This permanently deletes the note on every machine that shares this folder. This cannot be undone.</p></div>
    <div class="pi-dlg-foot"><span class="spacer"></span><button class="pi-btn" data-act="dlg-close">Cancel</button><button class="pi-btn danger" data-act="destroy-confirm" data-id="${R.esc(id)}">Delete forever</button></div>`)
  void dlg
}

async function doColor(id: string, color: NoteColorId): Promise<void> {
  S.pop = null
  renderPop()
  const res = await req('note.update', { id, patch: { color } })
  if (res?.note) upsertLocal(res.note)
}

async function doDuplicate(id: string): Promise<void> {
  const res = await req('note.duplicate', { id })
  if (res?.note) {
    upsertLocal(res.note)
    toast('Note duplicated')
  }
}

async function doCopy(id: string): Promise<void> {
  const n = note(id)
  if (!n) return
  const text = buildPrompt(n)
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.append(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    } catch {
      /* clipboard unavailable */
    }
  }
  toast('Copied note text')
}

function upsertLocal(n: Note): void {
  const i = S.notes.findIndex((x) => x.id === n.id)
  if (i === -1) S.notes.push(n)
  else S.notes[i] = n
  renderSubhead()
  renderBoard()
  renderEditor()
}

// ------------------------------------------------------------------ composer

let draftTimer: ReturnType<typeof setTimeout> | null = null

async function openComposer(): Promise<void> {
  if (S.composer.open) return
  const ctx = await req('context.get').catch(() => null)
  if (ctx) S.context = ctx
  const defaultAssoc =
    S.filter === 'none'
      ? { project: null, workspace: null }
      : (ctx?.suggestedAssociation ?? { project: null, workspace: null })
  S.composer = { open: true, title: '', body: '', color: 'default', noteId: null, association: defaultAssoc, createdHere: false }
  renderComposer()
}

function composerInput(field: 'title' | 'body', value: string): void {
  S.composer[field] = value
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = setTimeout(() => void saveDraft(), 350)
}

async function saveDraft(): Promise<void> {
  const c = S.composer
  if (!c.open) return
  if (!c.noteId) {
    if (isEmptyNote(c.title, c.body)) return
    const res = await req('note.create', { title: c.title, body: c.body, color: c.color, association: c.association })
    if (res?.note) {
      c.noteId = res.note.id
      c.createdHere = true
      upsertLocal(res.note)
    }
  } else {
    const res = await req('note.update', { id: c.noteId, patch: { title: c.title, body: c.body, color: c.color } })
    if (res?.note) upsertLocal(res.note)
  }
}

async function closeComposer(): Promise<void> {
  const c = S.composer
  if (!c.open) return
  if (draftTimer) {
    clearTimeout(draftTimer)
    draftTimer = null
  }
  await saveDraft()
  if (c.noteId && c.createdHere && isEmptyNote(c.title, c.body)) {
    await req('note.delete', { id: c.noteId }).catch(() => null)
    toast('Empty note discarded', 'ok', { label: 'Undo', run: () => void req('note.restore', { id: c.noteId! }) })
  }
  S.composer = { open: false, title: '', body: '', color: 'default', noteId: null, association: null, createdHere: false }
  renderComposer()
}

// ------------------------------------------------------------------ drag & drop

function onDragStart(e: DragEvent): void {
  const card = (e.target as HTMLElement).closest<HTMLElement>('.note')
  if (!card || !card.draggable) return
  e.dataTransfer?.setData('text/plain', card.dataset.id ?? '')
  e.dataTransfer!.effectAllowed = 'move'
  card.classList.add('dragging')
}

function onDragOver(e: DragEvent): void {
  const card = (e.target as HTMLElement).closest<HTMLElement>('.note')
  document.querySelectorAll('.drop-before,.drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'))
  if (!card || !card.draggable) return
  e.preventDefault()
  const rect = card.getBoundingClientRect()
  const before = e.clientY < rect.top + rect.height / 2
  card.classList.add(before ? 'drop-before' : 'drop-after')
  ;(card as any)._dropBefore = before
}

async function onDrop(e: DragEvent): Promise<void> {
  const card = (e.target as HTMLElement).closest<HTMLElement>('.note')
  if (!card) return
  e.preventDefault()
  const draggedId = (e.dataTransfer?.getData('text/plain') || card.dataset.id) ?? ''
  const section = card.closest('[data-section]')?.getAttribute('data-section') ?? 'others'
  const before = (card as any)._dropBefore !== false
  const targetId = before ? card.dataset.id ?? null : nextSiblingId(card)
  const dragged = note(draggedId ?? '')
  if (!dragged || draggedId === card.dataset.id) return
  const all = S.notes.filter((n) => n.state === 'active' && sectionOf(n) === section)
  const map = computeReorder(all, draggedId, targetId)
  if (map.size === 0) return
  await req('note.reorder', { orders: Object.fromEntries(map) })
}

function nextSiblingId(card: HTMLElement): string | null {
  let sib = card.nextElementSibling as HTMLElement | null
  while (sib && !sib.classList.contains('note')) sib = sib.nextElementSibling as HTMLElement | null
  return sib?.dataset.id ?? null
}

function onDragEnd(): void {
  document.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'))
  document.querySelectorAll('.drop-before,.drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'))
}

// ------------------------------------------------------------------ global events

function bindEvents(): void {
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    const link = target.closest<HTMLAnchorElement>('[data-href]')
    if (link) {
      e.preventDefault()
      const href = link.getAttribute('data-href') ?? link.href
      if (/^https?:\/\//i.test(href)) void orca.shell?.openExternal(href)
      return
    }
    const actEl = target.closest<HTMLElement>('[data-act]')
    if (!actEl) {
      // click outside composer closes it; click outside pop closes pop
      if (S.composer.open && !target.closest('[data-composer]') && !target.closest('.pi-dlg') && !target.closest('.pi-pop')) {
        void closeComposer()
      }
      if (S.pop && !target.closest('.pi-pop') && !target.closest('[data-act="color"]') && !target.closest('[data-act="more"]')) {
        S.pop = null
        renderPop()
      }
      return
    }
    const act = actEl.dataset.act!
    const id = actEl.dataset.id ?? ''
    void handleAct(act, actEl, id, e)
  })

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (S.pop) {
        S.pop = null
        renderPop()
        return
      }
      if (els.dlgZone.querySelector('dialog')) {
        dismissDialogs()
        return
      }
      if (S.composer.open) {
        e.preventDefault()
        void closeComposer()
      }
      return
    }
    if (e.key === 'Enter' && S.composer.open && document.activeElement?.matches('input.pi-title')) {
      e.preventDefault()
      els.composer.querySelector<HTMLTextAreaElement>('textarea.pi-body')?.focus()
    }
  })

  document.addEventListener('input', (e) => {
    const target = e.target as HTMLElement
    if (target.matches('[data-act="search"]')) {
      const next = (target as HTMLInputElement).value
      const hadQuery = S.query !== ''
      S.query = next
      if (hadQuery !== (next !== '')) {
        const label = target.closest('.pi-search')
        if (label) {
          const existing = label.querySelector('.pi-search-clear')
          if (next && !existing) {
            const btn = document.createElement('button')
            btn.type = 'button'
            btn.className = 'pi-search-clear'
            btn.dataset.act = 'search-clear'
            btn.title = 'Clear search'
            btn.setAttribute('aria-label', 'Clear search')
            btn.innerHTML = icon('close', 12)
            label.append(btn)
          } else if (!next && existing) {
            existing.remove()
          }
        }
      }
      renderBoard()
      return
    }
    if (target.matches('[data-composer] [data-field="title"]')) {
      composerInput('title', (target as HTMLInputElement).value)
      return
    }
    if (target.matches('[data-composer] [data-field="body"]')) {
      const ta = target as HTMLTextAreaElement
      autoGrow(ta)
      composerInput('body', ta.value)
      return
    }
    if (target.matches('dialog [data-field="title"]')) {
      editorInput('title', (target as HTMLInputElement).value)
      return
    }
    if (target.matches('dialog [data-field="body"]')) {
      editorInput('body', (target as HTMLTextAreaElement).value)
      return
    }
    if (target.matches('[data-send="model"]') && S.send) {
      S.send.model = (target as HTMLInputElement).value
      return
    }
    if (target.matches('[data-send="custom-agent"]') && S.send) {
      S.send.customAgent = (target as HTMLInputElement).value
      return
    }
    if (target.matches('[data-send="prompt"]') && S.send) {
      S.send.prompt = (target as HTMLTextAreaElement).value
    }
  })

  document.addEventListener('change', (e) => {
    const target = e.target as HTMLElement
    if (target.matches('[data-send]')) {
      void sendChange(target)
      return
    }
    if (target.matches('[data-assoc="project"]')) {
      if (S.assocId) renderAssoc((target as HTMLSelectElement).value)
    }
  })

  document.addEventListener('dragstart', onDragStart)
  document.addEventListener('dragover', onDragOver)
  document.addEventListener('drop', (e) => void onDrop(e))
  document.addEventListener('dragend', onDragEnd)
}

let editorTimer: ReturnType<typeof setTimeout> | null = null
function editorInput(field: 'title' | 'body', value: string): void {
  const n = S.editorId ? note(S.editorId) : undefined
  if (!n) return
  if (field === 'title') n.title = value
  else n.body = value
  if (editorTimer) clearTimeout(editorTimer)
  editorTimer = setTimeout(() => {
    void req('note.update', { id: n.id, patch: { title: n.title, body: n.body } })
  }, 400)
}

async function sendChange(target: HTMLElement): Promise<void> {
  const s = S.send
  if (!s) return
  const field = target.dataset.send!
  if (field === 'project') {
    s.projectId = (target as HTMLSelectElement).value
    s.workspaceId = ''
    renderSend()
    return
  }
  if (field === 'workspace') {
    s.workspaceId = (target as HTMLSelectElement).value
    await refreshSendAgents()
    return
  }
  if (field === 'newworktree') {
    s.newWorktree = (target as HTMLInputElement).checked
    renderSend()
    return
  }
  if (field === 'worktree-name') {
    s.worktreeName = (target as HTMLInputElement).value
    return
  }
  if (field === 'mode') {
    s.mode = (target as HTMLElement).dataset.mode as SendState['mode']
    renderSend()
    return
  }
  if (field === 'agent') {
    s.agent = (target as HTMLSelectElement).value
    renderSend()
    return
  }
  if (field === 'custom-agent') {
    s.customAgent = (target as HTMLInputElement).value
    return
  }
  if (field === 'model') {
    s.model = (target as HTMLInputElement).value
    return
  }
  if (field === 'session') {
    s.sessionId = (target as HTMLSelectElement).value
    const sess = s.sessions.find((x) => x.sessionId === s.sessionId)
    if (sess) s.agent = sess.agent
    return
  }
  if (field === 'prompt') {
    s.prompt = (target as HTMLTextAreaElement).value
  }
}

async function handleAct(act: string, el: HTMLElement, id: string, e: MouseEvent): Promise<void> {
  switch (act) {
    case 'new-note':
      await openComposer()
      break
    case 'composer-done':
      await closeComposer()
      break
    case 'composer-color': {
      const next = (el.dataset.color ?? 'default') as NoteColorId
      S.composer.color = next
      const comp = els.composer.querySelector<HTMLElement>('[data-composer]')
      if (comp) {
        comp.dataset.color = next
        comp.querySelectorAll<HTMLElement>('[data-act="composer-color"]').forEach((dot) => {
          dot.setAttribute('aria-checked', String(dot.dataset.color === next))
        })
      }
      if (S.composer.noteId) {
        const res = await req('note.update', { id: S.composer.noteId, patch: { color: next } })
        if (res?.note) upsertLocal(res.note)
      }
      break
    }
    case 'composer-assoc-clear': {
      S.composer.association = { project: null, workspace: null }
      updateComposerAssocDom()
      if (S.composer.noteId) {
        const res = await req('note.update', { id: S.composer.noteId, patch: { association: S.composer.association } })
        if (res?.note) upsertLocal(res.note)
      }
      break
    }
    case 'composer-assoc-pick': {
      const ctx = await req('context.get').catch(() => null)
      if (ctx) S.context = ctx
      S.assocId = COMPOSER_ASSOC_ID
      renderAssoc()
      break
    }
    case 'search':
      break
    case 'search-clear': {
      S.query = ''
      renderHeader()
      renderBoard()
      els.header.querySelector<HTMLInputElement>('[data-act="search"]')?.focus()
      break
    }
    case 'send-mode': {
      if (!S.send) break
      const mode = el.dataset.mode as SendState['mode']
      if (mode === 'existing' || mode === 'new' || mode === 'resume') {
        S.send.mode = mode
        renderSend()
      }
      break
    }
    case 'send-pick-agent': {
      if (!S.send) break
      S.send.mode = 'existing'
      const term = el.dataset.terminal || null
      const orcaSess = el.dataset.orcaSession || null
      S.send.terminalId = term
      S.send.orcaSessionId = term ? null : orcaSess
      S.send.selectedAgentName = el.dataset.agentName || null
      renderSend()
      break
    }
    case 'send-effort': {
      if (!S.send) break
      S.send.effort = el.dataset.effort ?? ''
      renderSend()
      break
    }
    case 'view':
      S.viewMode = el.dataset.view as ViewMode
      await orca.storage.set(STORAGE_KEYS.view, S.viewMode).catch(() => {})
      renderSubhead()
      renderBoard()
      break
    case 'filter':
      S.filter = el.dataset.filter as BoardFilter
      await orca.storage.set(STORAGE_KEYS.filter, S.filter).catch(() => {})
      renderSubhead()
      if (!S.composer.open) renderComposer()
      renderBoard()
      break
    case 'layout': {
      S.layout = S.layout === 'cards' ? 'list' : 'cards'
      await orca.settings.set('layout', S.layout).catch(() => {})
      renderHeader()
      renderBoard()
      break
    }
    case 'refresh':
      await req('storage.refresh').catch(() => null)
      await reloadNotes()
      toast('Refreshed from disk')
      break
    case 'storage':
      S.storageDlg = true
      renderStorage()
      break
    case 'storage-refresh': {
      await req('storage.refresh').catch(() => null)
      await reloadNotes()
      renderStorage()
      break
    }
    case 'storage-set':
      await setStorageDir((els.dlgZone.querySelector('#storage-dir') as HTMLInputElement)?.value ?? '', false)
      break
    case 'storage-set-create':
      await setStorageDir((els.dlgZone.querySelector('#storage-dir') as HTMLInputElement)?.value ?? '', true)
      break
    case 'storage-default':
      await setStorageDir('', false)
      break
    case 'pin':
      await doPin(id)
      break
    case 'color':
      S.pop = { kind: 'color', id, x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY }
      renderPop()
      break
    case 'color-set':
      await doColor(id, (el.dataset.color ?? 'default') as Note['color'])
      break
    case 'more':
      S.pop = { kind: 'menu', id, x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY }
      renderPop()
      break
    case 'archive':
      closePop()
      await doArchive(id)
      break
    case 'unarchive':
      closePop()
      await doUnarchive(id)
      break
    case 'delete':
      closePop()
      await doDelete(id)
      break
    case 'restore':
      closePop()
      await doRestore(id)
      break
    case 'destroy':
      closePop()
      await doDestroy(id)
      break
    case 'destroy-confirm':
      await req('note.destroy', { id })
      dismissDialogs()
      toast('Note deleted forever')
      break
    case 'duplicate':
      closePop()
      await doDuplicate(id)
      break
    case 'copy':
      closePop()
      await doCopy(id)
      break
    case 'send':
      closePop()
      flushEditorDraft()
      await openSend(id)
      break
    case 'assoc':
      closePop()
      flushEditorDraft()
      S.assocId = id
      renderAssoc()
      break
    case 'assoc-save': {
      const projectSel = els.dlgZone.querySelector<HTMLSelectElement>('[data-assoc="project"]')
      const wsSel = els.dlgZone.querySelector<HTMLSelectElement>('[data-assoc="workspace"]')
      const projects = S.context?.projects ?? []
      const workspaces = S.context?.workspaces ?? []
      const pid = projectSel?.value ?? ''
      const wid = wsSel?.value ?? ''
      const project = pid ? projects.find((p) => p.id === pid) : null
      const workspace = wid ? workspaces.find((w) => w.id === wid) : null
      const association: NoteAssociation = {
        project: project ? { id: project.id, name: project.name, path: project.path, remote: project.remote ?? null, hostId: project.hostId } : null,
        workspace: workspace ? { id: workspace.id, name: workspace.name, branch: workspace.branch, path: workspace.path, hostId: workspace.hostId, projectId: workspace.projectId ?? null } : null
      }
      if (id === COMPOSER_ASSOC_ID) {
        S.composer.association = association
        S.assocId = null
        closeDialogs()
        updateComposerAssocDom()
        if (S.composer.noteId) {
          const res = await req('note.update', { id: S.composer.noteId, patch: { association } })
          if (res?.note) upsertLocal(res.note)
        }
        break
      }
      const n = note(id)
      if (!n) break
      const res = await req('note.update', { id, patch: { association } })
      if (res?.note) upsertLocal(res.note)
      S.assocId = null
      closeDialogs()
      if (S.editorId) renderEditor()
      break
    }
    case 'dlg-close':
      if (S.assocId) {
        S.assocId = null
        closeDialogs()
        if (S.editorId) renderEditor()
      } else {
        dismissDialogs()
      }
      break
    case 'send-run':
      await runSend()
      break
  }
}

// Card click (not on a control) opens the editor.
function bindCardClicks(): void {
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    if (target.closest('[data-act]') || target.closest('a') || target.closest('.pi-dlg') || target.closest('.pi-pop')) return
    const card = target.closest<HTMLElement>('.note[data-note]')
    if (card?.dataset.id) {
      S.editorId = card.dataset.id
      renderEditor()
    }
  })
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    const target = e.target as HTMLElement
    if (target.matches('.note[data-note]') && e.key === 'Enter') {
      S.editorId = target.dataset.id ?? null
      renderEditor()
      return
    }
    if (target.matches('[data-act="new-note"], [data-act="send-pick-agent"]')) {
      e.preventDefault()
      target.click()
    }
  })
}

// ------------------------------------------------------------------ data loading

async function reloadNotes(): Promise<void> {
  const res = await req('notes.get')
  if (res) {
    S.notes = res.notes
    S.rev = res.rev
    S.storage = res.storage
    renderHeader()
    renderSubhead()
    renderBoard()
    renderEditor()
  }
}

let revTimer: ReturnType<typeof setTimeout> | null = null

async function boot(view: View): Promise<void> {
  S = {
    view,
    notes: [],
    rev: 0,
    storage: null,
    context: null,
    filter: 'all',
    viewMode: 'notes',
    query: '',
    layout: 'cards',
    composer: { open: false, title: '', body: '', color: 'default', noteId: null, association: null, createdHere: false },
    editorId: null,
    send: null,
    assocId: null,
    storageDlg: false,
    pop: null
  }

  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  document.body.innerHTML = ''
  const app = document.createElement('div')
  app.className = 'pi-app'
  app.dataset.view = view
  app.innerHTML = `<div class="pi-header-slot"></div><div class="pi-subhead-slot"></div><div class="pi-composer-slot"></div><div class="pi-scroll"><div class="pi-board-slot"></div></div><div class="pi-toast-zone"></div><div class="pi-pop-zone"></div><div class="pi-dlg-zone"></div>`
  document.body.append(app)
  els = {
    app,
    header: app.querySelector('.pi-header-slot')!,
    subhead: app.querySelector('.pi-subhead-slot')!,
    composer: app.querySelector('.pi-composer-slot')!,
    board: app.querySelector('.pi-board-slot')!,
    toastZone: app.querySelector('.pi-toast-zone')!,
    popZone: app.querySelector('.pi-pop-zone')!,
    dlgZone: app.querySelector('.pi-dlg-zone')!
  }

  bindEvents()
  bindCardClicks()

  // persisted view prefs (machine-local, shared between views via the plugin store)
  try {
    const filter = await orca.storage.get(STORAGE_KEYS.filter)
    if (filter === 'all' || filter === 'project' || filter === 'none') S.filter = filter
    const viewMode = await orca.storage.get(STORAGE_KEYS.view)
    if (viewMode === 'notes' || viewMode === 'archive' || viewMode === 'trash') S.viewMode = viewMode
    const layout = await orca.settings.get('layout')
    if (layout === 'list' || layout === 'cards') S.layout = layout
  } catch {
    /* defaults */
  }

  // subscriptions: worker posts, storage rev changes, theme
  orca.plugin.on('notes.changed', (payload: any) => {
    if (payload?.notes) {
      S.notes = payload.notes
      S.rev = payload.rev
      if (payload.storage) S.storage = payload.storage
      renderHeader()
      renderSubhead()
      renderBoard()
      renderEditor()
    } else {
      if (revTimer) clearTimeout(revTimer)
      revTimer = setTimeout(() => void reloadNotes(), 150)
    }
  })
  orca.plugin.on('context.changed', (payload: any) => {
    if (payload?.context) {
      S.context = payload.context
      renderSubhead()
      if (!S.composer.open) renderComposer()
    }
  })
  orca.plugin.on('postit.newNote', () => void openComposer())
  orca.storage.onDidChange(({ key }) => {
    if (key === STORAGE_KEYS.rev) {
      if (revTimer) clearTimeout(revTimer)
      revTimer = setTimeout(() => void reloadNotes(), 150)
    }
  })
  orca.on('workspace.changed', () => {
    void req('context.get').then((ctx) => {
      if (ctx) {
        S.context = ctx
        renderSubhead()
        if (!S.composer.open) renderComposer()
      }
    }).catch(() => {})
  })

  renderAll()
  await Promise.all([reloadNotes(), (async () => {
    const ctx = await req('context.get').catch(() => null)
    if (ctx) {
      S.context = ctx
      renderSubhead()
      if (!S.composer.open) renderComposer()
    }
  })()])
  const pending = await req('ui.consumeNewNote').catch(() => null)
  if (pending?.pending) await openComposer()
}

export function start(view: View): void {
  void boot(view)
}
