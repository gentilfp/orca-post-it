// Worker-side integration with Orca: context, projects, worktrees, agents, dispatch.
// All host calls live here so the rest of the plugin never touches the host API directly.

import { execFile, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pathsEqual } from './note'
import type {
  AgentInfo,
  ContextInfo,
  DispatchInput,
  DispatchResult,
  InstalledAgent,
  Note,
  NoteAssociation,
  ProjectInfo,
  SessionInfo,
  WorkspaceInfo
} from './types'

type Host = {
  call: (method: string, params?: unknown, options?: { signal?: AbortSignal }) => Promise<any>
  has: (method: string) => boolean
}

// ------------------------------------------------------------------ discovery helpers

/** Orca's known agent kinds (the ids `agent.launch`/`agent.resume` accept, host API 1.9+).
 *  The host API has no "list agent types" method, so this typed list is the discovery source. */
export const AGENT_TYPES: readonly { id: string; label: string }[] = [
  { id: 'claude', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
  { id: 'opencode', label: 'OpenCode' },
  { id: 'opencode2', label: 'OpenCode 2' },
  { id: 'codebuddy', label: 'CodeBuddy' },
  { id: 'qoder', label: 'Qoder' },
  { id: 'qoder-cn', label: 'Qoder (CN)' },
  { id: 'qwen-code', label: 'Qwen Code' },
  { id: 'antigravity', label: 'Antigravity' },
  { id: 'pi', label: 'Pi' },
  { id: 'mimo-code', label: 'Mimo Code' },
  { id: 'droid', label: 'Droid' },
  { id: 'grok', label: 'Grok' },
  { id: 'devin', label: 'Devin' },
  { id: 'omp', label: 'OMP' },
  { id: 'prime-agent', label: 'Prime Agent' },
  { id: 'copilot', label: 'GitHub Copilot' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'kimi', label: 'Kimi' },
  { id: 'muse', label: 'Muse' },
  { id: 'zcode', label: 'Z Code' },
  { id: 'dsh', label: 'DSH' },
  { id: 'jcode', label: 'JCode' },
  { id: 'kiro', label: 'Kiro' },
  { id: 'hermes', label: 'Hermes' }
]

export function agentLabel(id: string): string {
  return AGENT_TYPES.find((a) => a.id === id)?.label ?? id
}

export const CUSTOM_AGENT_ID = '__custom__'
export const AGENT_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/

/** Normalizes a Git remote URL into a portable identity: "github.com/owner/repo". */
export function normalizeRemote(url: string): string | null {
  let value = url.trim()
  if (!value) return null
  value = value.replace(/^[a-z]+:\/\//i, '')
  value = value.replace(/^[^@/]+@/, '') // git@host: → host:
  value = value.replace(/:/g, '/')
  value = value.replace(/\/+$/, '').replace(/\.git$/i, '')
  value = value.toLowerCase()
  if (!value.includes('/')) return null
  return value
}

const remoteCache = new Map<string, string | null>()

/** Reads a project's origin remote (portable identity) via git; cached per path. */
export function gitRemote(projectPath: string): string | null {
  if (remoteCache.has(projectPath)) return remoteCache.get(projectPath) ?? null
  let remote: string | null = null
  try {
    const out = execFileSync('git', ['-C', projectPath, 'remote', 'get-url', 'origin'], {
      timeout: 5000,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    })
    remote = normalizeRemote(String(out).trim())
  } catch {
    remote = null
  }
  remoteCache.set(projectPath, remote)
  return remote
}

function resolveOrcaBin(): string {
  if (process.platform === 'darwin' && fs.existsSync('/Applications/Orca.app/Contents/Resources/bin/orca')) {
    return '/Applications/Orca.app/Contents/Resources/bin/orca'
  }
  return 'orca'
}

function runCli(args: string[], timeoutMs = 20000): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const run = (bin: string, allowFallback: boolean) => {
      execFile(bin, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => {
        if (error) {
          const code = (error as NodeJS.ErrnoException).code
          if (allowFallback && code === 'ENOENT') {
            const fallback = resolveOrcaBin()
            if (fallback !== bin) {
              run(fallback, false)
              return
            }
          }
          resolve({ ok: false, stdout: String(stdout), stderr: String(stderr) || error.message })
        } else {
          resolve({ ok: true, stdout: String(stdout), stderr: String(stderr) })
        }
      })
    }
    run('orca', true)
  })
}

// ------------------------------------------------------------------ context

export async function readContext(host: Host): Promise<ContextInfo['current']> {
  try {
    const result = await host.call('workspace.readContext')
    return result ?? null
  } catch {
    return null
  }
}

export async function listWorkspaces(host: Host): Promise<WorkspaceInfo[]> {
  try {
    const result = await host.call('workspace.list')
    const rows = (result?.workspaces ?? []) as any[]
    return rows.map((w) => ({
      id: String(w.id),
      kind: w.kind === 'folder' ? 'folder' : 'worktree',
      name: String(w.name ?? w.path ?? w.id),
      project: w.project ?? null,
      projectId: w.projectId ?? null,
      path: String(w.path ?? ''),
      branch: w.branch ? String(w.branch).replace(/^refs\/heads\//, '') : null,
      hostId: w.hostId ?? null
    }))
  } catch {
    return []
  }
}

export async function listProjects(host: Host): Promise<ProjectInfo[]> {
  try {
    const result = await host.call('project.list')
    const rows = (result?.projects ?? []) as any[]
    return rows.map((p) => ({
      id: String(p.id),
      name: String(p.name ?? p.path ?? p.id),
      kind: p.kind === 'folder' ? 'folder' : 'git',
      hostId: p.hostId ?? null,
      path: String(p.path ?? ''),
      hidden: p.hidden === true
    }))
  } catch {
    return []
  }
}

export async function buildContext(host: Host): Promise<ContextInfo> {
  const [current, projects, workspaces] = await Promise.all([readContext(host), listProjects(host), listWorkspaces(host)])
  const projectById = new Map(projects.map((p) => [p.id, p]))
  for (const project of projects) {
    if (project.kind === 'git' && project.path && !remoteCache.has(project.path)) {
      project.remote = gitRemote(project.path)
    }
  }
  const enrichedWorkspaces: WorkspaceInfo[] = workspaces.map((w) => ({
    ...w,
    projectName: w.projectId ? (projectById.get(w.projectId)?.name ?? w.project ?? null) : (w.project ?? null)
  }))
  return { current, projects, workspaces: enrichedWorkspaces }
}

/** The association a brand-new note should inherit: active worktree, else its project, else none. */
export function suggestedAssociation(ctx: ContextInfo): NoteAssociation {
  const current = ctx.current
  if (!current?.workspaceId) return { project: null, workspace: null }
  const workspace = ctx.workspaces.find((w) => w.id === current.workspaceId)
  if (!workspace) return { project: null, workspace: null }
  const project = workspace.projectId ? ctx.projects.find((p) => p.id === workspace.projectId) : undefined
  return {
    project: project
      ? { id: project.id, name: project.name, path: project.path, remote: project.remote ?? null, hostId: project.hostId }
      : null,
    workspace: {
      id: workspace.id,
      name: workspace.name,
      branch: workspace.branch,
      path: workspace.path,
      hostId: workspace.hostId,
      projectId: workspace.projectId ?? null
    }
  }
}

// ------------------------------------------------------------------ resolution

export function resolveProjectId(ref: { id: string; remote?: string | null; path?: string } | null | undefined, projects: ProjectInfo[]): { available: boolean; resolvedId?: string } {
  if (!ref) return { available: false }
  const byId = projects.find((p) => p.id === ref.id)
  if (byId) return { available: true, resolvedId: byId.id }
  if (ref.remote) {
    const byRemote = projects.find((p) => p.remote && p.remote === ref.remote)
    if (byRemote) return { available: true, resolvedId: byRemote.id }
  }
  if (ref.path) {
    const byPath = projects.find((p) => p.path && pathsEqual(p.path, ref.path!))
    if (byPath) return { available: true, resolvedId: byPath.id }
  }
  return { available: false }
}

export function resolveWorkspaceId(ref: { id: string; path?: string } | null | undefined, workspaces: WorkspaceInfo[]): { available: boolean; resolvedId?: string } {
  if (!ref) return { available: false }
  const byId = workspaces.find((w) => w.id === ref.id)
  if (byId) return { available: true, resolvedId: byId.id }
  if (ref.path) {
    const byPath = workspaces.find((w) => w.path && pathsEqual(w.path, ref.path!))
    if (byPath) return { available: true, resolvedId: byPath.id }
  }
  return { available: false }
}

// ------------------------------------------------------------------ dispatch

function parseJson(raw: string): any {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function worktreePathFromId(worktreeId: string | null | undefined): string {
  if (!worktreeId) return ''
  const idx = worktreeId.indexOf('::')
  return idx >= 0 ? worktreeId.slice(idx + 2) : worktreeId
}

export async function listInstalledAgents(workspacePath?: string): Promise<InstalledAgent[]> {
  const args = ['agent', 'installed', '--json']
  if (workspacePath && fs.existsSync(workspacePath)) args.push('--worktree', `path:${workspacePath}`)
  let res = await runCli(args, 10000)
  if (!res.ok && workspacePath) {
    res = await runCli(['agent', 'installed', '--json'], 10000)
  }
  if (!res.ok) return []
  const parsed = parseJson(res.stdout)
  const rows = (parsed?.result?.agents ?? []) as any[]
  return rows
    .filter((a) => typeof a?.id === 'string' && a.id)
    .map((a) => ({ id: String(a.id), name: String(a.name ?? a.id), default: a.default === true }))
}

export async function listAgents(host: Host, workspaceId: string, workspacePath?: string): Promise<AgentInfo[]> {
  const [hostRes, cliRes] = await Promise.all([
    host.call('agents.list', { workspaceId }).catch(() => ({ agents: [] })),
    workspacePath && fs.existsSync(workspacePath) ? runCli(['agent', 'list', '--json'], 8000) : Promise.resolve(null)
  ])
  const hostAgents = ((hostRes?.agents ?? []) as AgentInfo[]).map((a) => ({
    ...a,
    kind: a.terminalId ? ('terminal' as const) : a.kind
  }))
  if (!cliRes?.ok || !workspacePath) return hostAgents

  const parsed = parseJson(cliRes.stdout)
  const cliRows = ((parsed?.result?.agents ?? []) as any[]).filter((row) => {
    const wtPath = worktreePathFromId(row?.worktreeId)
    return wtPath && pathsEqual(wtPath, workspacePath)
  })
  if (cliRows.length === 0) return hostAgents

  const merged: AgentInfo[] = []
  const usedCli = new Set<number>()

  for (const a of hostAgents) {
    if (a.terminalId) {
      merged.push(a)
      continue
    }
    const idx = cliRows.findIndex(
      (r, i) => !usedCli.has(i) && r.kind === 'chat' && r.agent === a.agent
    )
    if (idx >= 0) {
      usedCli.add(idx)
      const r = cliRows[idx]
      merged.push({
        ...a,
        orcaSessionId: String(r.orcaSessionId ?? ''),
        kind: 'chat',
        title: (r.title as string | null) ?? a.title,
        state: (r.state as AgentInfo['state']) ?? a.state
      })
    } else {
      merged.push(a)
    }
  }

  for (let i = 0; i < cliRows.length; i += 1) {
    if (usedCli.has(i)) continue
    const r = cliRows[i]
    if (r.kind !== 'chat' || !r.orcaSessionId) continue
    merged.push({
      terminalId: null,
      orcaSessionId: String(r.orcaSessionId),
      kind: 'chat',
      title: (r.title as string | null) ?? null,
      agent: (r.agent as string | null) ?? null,
      state: (r.state as AgentInfo['state']) ?? 'done',
      stateStartedAt: Number(r.updatedAt ?? Date.now()),
      sessionId: null,
      task: null
    })
  }
  return merged
}

export async function listSessions(host: Host, workspaceId?: string): Promise<SessionInfo[]> {
  if (!host.has('agent.listSessions')) return []
  try {
    const result = await host.call('agent.listSessions', workspaceId ? { workspaceId, limit: 25 } : { limit: 25 })
    return (result?.sessions ?? []) as SessionInfo[]
  } catch {
    return []
  }
}

/**
 * Destination precedence for a note:
 * 1. the note's worktree, 2. a workspace of the note's project, 3. the current worktree, 4. none.
 */
export function suggestDestination(
  note: Note,
  ctx: ContextInfo
): { workspaceId: string | null; projectId: string | null; reason: string } {
  const assoc = note.association
  if (assoc?.workspace) {
    const resolved = resolveWorkspaceId(assoc.workspace, ctx.workspaces)
    if (resolved.available && resolved.resolvedId) {
      return { workspaceId: resolved.resolvedId, projectId: assoc.workspace.projectId ?? assoc.project?.id ?? null, reason: 'note worktree' }
    }
    // An associated but unavailable worktree must not silently redirect elsewhere.
    return {
      workspaceId: null,
      projectId: assoc.workspace.projectId ?? assoc.project?.id ?? null,
      reason: 'note worktree is unavailable; choose a replacement'
    }
  }
  if (assoc?.project) {
    const resolved = resolveProjectId(assoc.project, ctx.projects)
    const pid = resolved.available ? resolved.resolvedId! : assoc.project.id
    const candidates = ctx.workspaces.filter((w) => w.projectId === pid)
    if (candidates.length > 0) {
      const local = candidates.find((w) => !w.hostId || w.hostId === 'local') ?? candidates[0]
      return { workspaceId: local.id, projectId: pid, reason: 'note project' }
    }
    return { workspaceId: null, projectId: pid, reason: 'note project has no workspace yet' }
  }
  if (ctx.current?.workspaceId) {
    return { workspaceId: ctx.current.workspaceId, projectId: null, reason: 'current worktree' }
  }
  return { workspaceId: null, projectId: null, reason: 'no workspace available' }
}

async function focusTerminal(host: Host, terminalId: string): Promise<void> {
  try {
    await host.call('terminal.focus', { terminalId })
  } catch {
    /* focusing is best-effort */
  }
}

/**
 * Sends the prompt to an agent. Never modifies the note. Modes:
 * existing-agent (terminal.sendText into the agent's terminal), resume-session
 * (agent.resume then sendText), new-agent (agent.launch with prompt),
 * new-worktree (workspace.create with agent+prompt).
 */
export async function dispatch(
  host: Host,
  note: Note,
  input: DispatchInput,
  workspaces: WorkspaceInfo[],
  projects: ProjectInfo[] = []
): Promise<DispatchResult> {
  const prompt = input.prompt
  if (!prompt.trim()) return { ok: false, error: 'The prompt is empty.' }
  if (input.mode !== 'new-worktree' && !input.workspaceId) return { ok: false, error: 'Choose a worktree first.' }
  const workspace = workspaces.find((w) => w.id === input.workspaceId)
  const where = workspace ? `${workspace.projectName ? `${workspace.projectName} / ` : ''}${workspace.name}` : input.workspaceId

  try {
    if (input.mode === 'existing-agent') {
      if (input.orcaSessionId) {
        const subject = note.title.trim() || prompt.trim().split('\n')[0].slice(0, 80) || 'Post-it note'
        const body = `${prompt}\n\n(Sent from the user's Post-it sidebar — reply directly in this chat; do not call orca orchestration reply.)`
        const sent = await runCli(
          ['orchestration', 'send', '--from', 'post-it', '--to', `orca_session_id:${input.orcaSessionId}`, '--type', 'status', '--subject', subject, '--body', body, '--json'],
          20000
        )
        const parsed = parseJson(sent.stdout)
        if (!sent.ok || parsed?.ok === false) {
          return { ok: false, error: parsed?.error?.message || sent.stderr || 'Could not deliver prompt to the chat agent.' }
        }
        const name = input.agent ? agentLabel(input.agent) : 'agent'
        return { ok: true, summary: `Sent to ${name} chat` }
      }
      if (!input.terminalId) return { ok: false, error: 'Choose an agent first.' }
      const agents = await listAgents(host, input.workspaceId!)
      const agent = agents.find((a) => a.terminalId === input.terminalId)
      if (!agent) return { ok: false, error: 'That agent is no longer running in this worktree. Refresh the list.' }
      const sent = await host.call('terminal.sendText', { terminalId: input.terminalId, text: prompt, enter: true })
      if (!sent?.accepted) return { ok: false, error: 'The terminal did not accept the prompt.' }
      await focusTerminal(host, input.terminalId)
      const name = agent.agent ? agentLabel(agent.agent) : agent.title ?? 'agent'
      return { ok: true, terminalId: input.terminalId, summary: `Sent to ${name}${agent.state === 'working' ? ' (busy; queued)' : ''}` }
    }
    if (input.mode === 'resume-session') {
      if (!input.sessionId || !input.agent) return { ok: false, error: 'Choose a session first.' }
      const resumed = await host.call('agent.resume', { workspaceId: input.workspaceId, agent: input.agent as any, sessionId: input.sessionId })
      if (!resumed?.terminalId) return { ok: false, error: 'The session could not be resumed.' }
      const sent = await host.call('terminal.sendText', { terminalId: resumed.terminalId, text: prompt, enter: true })
      if (!sent?.accepted) return { ok: false, error: 'The terminal did not accept the prompt.' }
      await focusTerminal(host, resumed.terminalId)
      return { ok: true, terminalId: resumed.terminalId, summary: `Sent to resumed ${agentLabel(input.agent)} session` }
    }
    if (input.mode === 'new-agent') {
      if (!input.agent || !AGENT_ID_PATTERN.test(input.agent)) return { ok: false, error: 'Choose an agent type.' }
      const model = input.model?.trim()
      const effort = input.effort?.trim()
      if ((model || effort) && workspace?.path) {
        if (effort && !model) return { ok: false, error: 'Enter a model ID to set reasoning effort.' }
        const args = ['agent', 'launch', '--agent', input.agent, '--worktree', `path:${workspace.path}`, '--prompt', prompt, '--focus', '--json']
        if (model) args.push('--model', model)
        if (effort) args.push('--effort', effort)
        const launched = await runCli(args, 25000)
        const parsed = parseJson(launched.stdout)
        if (!launched.ok || parsed?.ok === false) {
          return { ok: false, error: parsed?.error?.message || launched.stderr || 'The agent did not start.' }
        }
        return { ok: true, summary: `Started ${agentLabel(input.agent)}${model ? ` (${model}${effort ? ` · ${effort}` : ''})` : ''} in ${where}` }
      }
      const launched = await host.call('agent.launch', { workspaceId: input.workspaceId, agent: input.agent, prompt })
      if (!launched?.terminalId) return { ok: false, error: 'The agent did not start.' }
      await focusTerminal(host, launched.terminalId)
      return { ok: true, terminalId: launched.terminalId, summary: `Started ${agentLabel(input.agent)} in ${where}` }
    }
    if (input.mode === 'new-worktree') {
      if (!input.projectId) return { ok: false, error: 'Choose a project first.' }
      if (!input.agent || !AGENT_ID_PATTERN.test(input.agent)) return { ok: false, error: 'Choose an agent type.' }
      const model = input.model?.trim()
      const effort = input.effort?.trim()
      const project = projects.find((p) => p.id === input.projectId)
      if ((model || effort) && project?.path) {
        if (effort && !model) return { ok: false, error: 'Enter a model ID to set reasoning effort.' }
        const args = ['worktree', 'create', '--repo', `path:${project.path}`, '--agent', input.agent, '--prompt', prompt, '--json']
        const wtName = input.worktreeName?.trim()
        if (wtName) args.push('--name', wtName)
        if (model) args.push('--model', model)
        if (effort) args.push('--effort', effort)
        const created = await runCli(args, 30000)
        const parsed = parseJson(created.stdout)
        if (!created.ok || parsed?.ok === false) {
          return { ok: false, error: parsed?.error?.message || created.stderr || 'The worktree could not be created.' }
        }
        return { ok: true, summary: `Started ${agentLabel(input.agent)}${model ? ` (${model}${effort ? ` · ${effort}` : ''})` : ''} in a new worktree` }
      }
      const params: Record<string, unknown> = { projectId: input.projectId, agent: input.agent, prompt, open: true }
      if (input.hostId) params.hostId = input.hostId
      const wtName = input.worktreeName?.trim()
      if (wtName) params.name = wtName
      const base = input.baseBranch?.trim()
      if (base) params.baseBranch = base
      const created = await host.call('workspace.create', params)
      if (!created?.workspaceId) return { ok: false, error: 'The worktree could not be created.' }
      return { ok: true, workspaceId: created.workspaceId, terminalId: created.terminalId, summary: `Started ${agentLabel(input.agent)} in a new worktree` }
    }
    return { ok: false, error: `Unknown dispatch mode: ${input.mode}` }
  } catch (error) {
    const err = error as Error & { code?: string }
    return { ok: false, error: err?.message ?? String(error) }
  }
}

// ------------------------------------------------------------------ panel opening

/** Absolute path of the plugin folder, derived from this module's own location. */
export function pluginRootDir(): string {
  try {
    return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  } catch {
    return process.cwd()
  }
}

/** Best-effort discovery of this plugin's install key (local.<id> for dev folders). */
export function discoverPluginKey(rootDir: string): string {
  let id = 'post-it'
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'orca-plugin.json'), 'utf8'))
    if (typeof manifest.id === 'string') id = manifest.id
  } catch {
    /* keep default */
  }
  const userData = process.env.ORCA_USER_DATA_PATH
  if (userData) {
    try {
      const lock = JSON.parse(fs.readFileSync(path.join(userData, 'plugins', 'plugins.lock.json'), 'utf8'))
      const plugins = (lock?.plugins ?? {}) as Record<string, any>
      let realRoot: string
      try {
        realRoot = fs.realpathSync(rootDir)
      } catch {
        realRoot = rootDir
      }
      for (const [key, entry] of Object.entries(plugins)) {
        const source = entry?.source
        if (source?.kind === 'local-path' && typeof source.path === 'string') {
          try {
            if (fs.realpathSync(source.path) === realRoot) return key
          } catch {
            /* ignore */
          }
        }
      }
      const pluginsDir = path.join(userData, 'plugins')
      const rel = path.relative(pluginsDir, realRoot)
      if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
        const hash = rel.split(path.sep)[0]
        for (const [key, entry] of Object.entries(plugins)) {
          if (entry?.contentHash === hash) return key
        }
      }
    } catch {
      /* fall through */
    }
  }
  return `local.${id}`
}

/** Opens the Post-it panel in Orca's right sidebar. */
export async function openPanel(host: Host, pluginKey: string): Promise<{ opened: boolean; message?: string }> {
  const viaCli = await runCli(['plugin', 'open', pluginKey, '--panel', 'post-it'])
  if (viaCli.ok) return { opened: true }
  try {
    await host.call('commands.run', { action: 'sidebar.right.toggle' })
    return { opened: true, message: 'Opened the right sidebar; select the Post-it tab.' }
  } catch (error) {
    return { opened: false, message: `Could not open the panel: ${(error as Error).message}` }
  }
}
