// Worker tests: the full request surface over a mock host — notes CRUD, context, destination
// precedence, and real dispatch calls (terminal.sendText / agent.launch / workspace.create).
import { describe, test, assert, beforeEach, afterEach } from 'orca/testing'
import { mockHost, mountWorker, hostError } from 'orca/testing'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as main from './worker'

let root: string
let notesDir: string

function makeHost(overrides: Record<string, unknown> = {}) {
  return mockHost({
    settings: { storageDir: notesDir, layout: 'cards' },
    results: {
      'workspace.readContext': {
        workspaceId: 'ws-current',
        branch: 'main',
        displayName: 'main',
        terminals: [{ id: 't-current', title: 'main' }]
      },
      'workspace.list': {
        workspaces: [
          { id: 'ws-current', kind: 'worktree', name: 'main', project: 'proj-a', projectId: 'proj-a', path: '/repos/a', branch: 'refs/heads/main', hostId: 'local' },
          { id: 'ws-feature', kind: 'worktree', name: 'feature-x', project: 'proj-a', projectId: 'proj-a', path: '/repos/a-feat', branch: 'refs/heads/feature-x', hostId: 'local' },
          { id: 'ws-b', kind: 'worktree', name: 'main', project: 'proj-b', projectId: 'proj-b', path: '/repos/b', branch: 'refs/heads/main', hostId: 'local' }
        ],
        truncated: false
      },
      'project.list': {
        projects: [
          { id: 'proj-a', name: 'alpha', kind: 'git', hostId: 'local', path: '/repos/a' },
          { id: 'proj-b', name: 'beta', kind: 'git', hostId: 'local', path: '/repos/b' }
        ],
        truncated: false
      },
      'agents.list': {
        agents: [
          { terminalId: 't1', title: 'Codex', agent: 'codex', state: 'waiting', stateStartedAt: 1, sessionId: 's1', task: null },
          { terminalId: 't2', title: 'Claude', agent: 'claude', state: 'working', stateStartedAt: 2, sessionId: null, task: { title: 'fix bug' } }
        ]
      },
      'agent.listSessions': {
        sessions: [
          { sessionId: 's1', agent: 'codex', title: 'earlier chat', workspaceId: 'ws-current', hostId: 'local', branch: 'main', createdAt: 1, updatedAt: 2, messageCount: 3, totalTokens: 100, running: false }
        ],
        truncated: false
      },
      'terminal.sendText': { accepted: true },
      'agent.launch': { terminalId: 't-new' },
      'agent.resume': { terminalId: 't-resumed', started: true },
      'workspace.create': { workspaceId: 'ws-new', terminalId: 't-wt' },
      'terminal.focus': { focused: true },
      'workspace.open': { opened: true },
      'editor.open': { opened: true },
      'notifications.show': { delivered: true },
      ...overrides
    }
  })
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'postit-worker-'))
  notesDir = path.join(root, 'notes')
  fs.mkdirSync(path.join(notesDir, 'notes'), { recursive: true })
  fs.mkdirSync(path.join(notesDir, 'deleted'), { recursive: true })
})

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

describe('notes CRUD over the worker', () => {
  test('create → list → update → delete → restore → destroy', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const created = await worker.request('note.create', { title: 'T', body: 'B\nB2' })
    assert.equal(created.note.body, 'B\nB2')

    let listed = await worker.request('notes.get')
    assert.equal(listed.notes.length, 1)

    const updated = await worker.request('note.update', { id: created.note.id!, patch: { color: 'purple', pinned: true } })
    assert.equal(updated.note?.color, 'purple')
    assert.equal(updated.note?.pinned, true)

    const deleted = await worker.request('note.delete', { id: created.note.id! })
    assert.equal(deleted.note?.state, 'trashed')
    const restored = await worker.request('note.restore', { id: created.note.id! })
    assert.equal(restored.note?.state, 'active')
    const dup = await worker.request('note.duplicate', { id: created.note.id! })
    assert.notEqual(dup.note?.id, created.note.id!)
    assert.equal(dup.note?.body, 'B\nB2')
    assert.equal((await worker.request('notes.get')).notes.length, 2)

    const destroyed = await worker.request('note.destroy', { id: created.note.id! })
    assert.equal(destroyed.ok, true)
    listed = await worker.request('notes.get')
    assert.equal(listed.notes.length, 1)
    // tombstone on disk
    assert.ok(fs.readdirSync(path.join(notesDir, 'deleted')).some((f) => f.startsWith(created.note.id!)))
    await worker.deactivate()
  })

  test('empty notes can be created by the API but the UI never sends them', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const res = await worker.request('note.create', {})
    assert.equal(res.note.title, '')
    assert.equal(res.note.body, '')
    await worker.deactivate()
  })

  test('reorder persists', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const a = await worker.request('note.create', { body: 'a' })
    const b = await worker.request('note.create', { body: 'b' })
    await worker.request('note.reorder', { orders: { [b.note.id]: 1, [a.note.id]: 2 } })
    const listed = await worker.request('notes.get')
    assert.deepEqual(listed.notes.map((n: any) => n.body), ['b', 'a'])
    await worker.deactivate()
  })

  test('posts notes.changed to panels on mutation', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    await worker.request('note.create', { body: 'x' })
    assert.ok(worker.posts.some((p) => p.event === 'notes.changed'))
    await worker.deactivate()
  })
})

describe('context and association', () => {
  test('context.get suggests the active worktree + project', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const ctx = await worker.request('context.get')
    assert.equal(ctx.current?.workspaceId, 'ws-current')
    assert.equal(ctx.suggestedAssociation.workspace?.id, 'ws-current')
    assert.equal(ctx.suggestedAssociation.project?.id, 'proj-a')
    await worker.deactivate()
  })

  test('a note can be created without any association and reassigned later', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const created = await worker.request('note.create', { body: 'global', association: { project: null, workspace: null } })
    assert.equal(created.note.association.project, null)
    const assoc = {
      project: { id: 'proj-b', name: 'beta', path: '/repos/b', remote: null, hostId: 'local' },
      workspace: { id: 'ws-b', name: 'main', branch: 'main', path: '/repos/b', hostId: 'local', projectId: 'proj-b' }
    }
    const updated = await worker.request('note.update', { id: created.note.id!, patch: { association: assoc } })
    assert.equal(updated.note?.association.workspace?.id, 'ws-b')
    await worker.deactivate()
  })
})

describe('destination precedence', () => {
  test('note worktree > note project > current worktree', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const withWs = await worker.request('note.create', {
      body: 'x',
      association: {
        project: { id: 'proj-a', name: 'alpha' },
        workspace: { id: 'ws-feature', name: 'feature-x', projectId: 'proj-a' }
      }
    })
    let sug = await worker.request('agent.suggest', { noteId: withWs.note.id })
    assert.equal(sug.workspaceId, 'ws-feature')

    const projOnly = await worker.request('note.create', {
      body: 'y',
      association: { project: { id: 'proj-b', name: 'beta' }, workspace: null }
    })
    sug = await worker.request('agent.suggest', { noteId: projOnly.note.id })
    assert.equal(sug.workspaceId, 'ws-b')
    assert.equal(sug.projectId, 'proj-b')

    const global = await worker.request('note.create', { body: 'z' })
    sug = await worker.request('agent.suggest', { noteId: global.note.id })
    assert.equal(sug.workspaceId, 'ws-current')

    const gone = await worker.request('note.create', {
      body: 'w',
      association: { project: { id: 'proj-a', name: 'alpha' }, workspace: { id: 'ws-deleted', name: 'gone', projectId: 'proj-a' } }
    })
    sug = await worker.request('agent.suggest', { noteId: gone.note.id })
    assert.equal(sug.workspaceId, null)
    assert.match(sug.reason, /unavailable/)
    await worker.deactivate()
  })
})

describe('agent dispatch', () => {
  test('existing agent: terminal.sendText with the exact prompt, note unchanged', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const note = await worker.request('note.create', { title: 'Review PR #142', body: 'Check\nthe merge.' })
    const before = (await worker.request('notes.get')).notes[0]
    const result = await worker.request('agent.dispatch', {
      noteId: note.note.id!,
      prompt: 'Review PR #142\n\nCheck\nthe merge.',
      mode: 'existing-agent',
      workspaceId: 'ws-current',
      terminalId: 't1'
    })
    assert.equal(result.ok, true)
    assert.match(result.summary!, /Codex/)
    const sends = host.callsOf('terminal.sendText')
    assert.equal(sends.length, 1)
    assert.deepEqual(sends[0], { terminalId: 't1', text: 'Review PR #142\n\nCheck\nthe merge.', enter: true })
    assert.ok(host.callsOf('terminal.focus').length === 1)
    assert.ok(host.callsOf('notifications.show').length === 1)
    const after = (await worker.request('notes.get')).notes[0]
    assert.deepEqual(after, before) // dispatch never mutates the note
    await worker.deactivate()
  })

  test('new agent: agent.launch with note as initial prompt', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const note = await worker.request('note.create', { body: 'multiline\nprompt with "quotes" & <html>' })
    const result = await worker.request('agent.dispatch', {
      noteId: note.note.id!,
      prompt: 'multiline\nprompt with "quotes" & <html>',
      mode: 'new-agent',
      workspaceId: 'ws-feature',
      agent: 'codex'
    })
    assert.equal(result.ok, true)
    assert.deepEqual(host.callsOf('agent.launch')[0], {
      workspaceId: 'ws-feature',
      agent: 'codex',
      prompt: 'multiline\nprompt with "quotes" & <html>'
    })
    await worker.deactivate()
  })

  test('new worktree + agent: workspace.create', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const note = await worker.request('note.create', { body: 'go' })
    const result = await worker.request('agent.dispatch', {
      noteId: note.note.id!,
      prompt: 'go',
      mode: 'new-worktree',
      projectId: 'proj-a',
      hostId: 'local',
      agent: 'claude',
      worktreeName: 'postit-task'
    })
    assert.equal(result.ok, true)
    assert.deepEqual(host.callsOf('workspace.create')[0], {
      projectId: 'proj-a',
      hostId: 'local',
      name: 'postit-task',
      agent: 'claude',
      prompt: 'go',
      open: true
    })
    await worker.deactivate()
  })

  test('resume session: agent.resume then sendText into the resumed terminal', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const note = await worker.request('note.create', { body: 'continue please' })
    const result = await worker.request('agent.dispatch', {
      noteId: note.note.id!,
      prompt: 'continue please',
      mode: 'resume-session',
      workspaceId: 'ws-current',
      agent: 'codex',
      sessionId: 's1'
    })
    assert.equal(result.ok, true)
    assert.deepEqual(host.callsOf('agent.resume')[0], { workspaceId: 'ws-current', agent: 'codex', sessionId: 's1' })
    assert.deepEqual(host.callsOf('terminal.sendText')[0], { terminalId: 't-resumed', text: 'continue please', enter: true })
    await worker.deactivate()
  })

  test('double dispatch is refused; failures report clearly and keep the note', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const host = makeHost({
      'terminal.sendText': async () => {
        await gate
        return { accepted: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const note = await worker.request('note.create', { body: 'once' })
    const input = { noteId: note.note.id!, prompt: 'once', mode: 'existing-agent' as const, workspaceId: 'ws-current', terminalId: 't1' }
    const first = worker.request('agent.dispatch', input)
    const secondPromise = worker.request('agent.dispatch', input)
    // The mock resolves request promises in order, so release the gate first.
    setTimeout(() => release(), 100)
    const second = await secondPromise
    assert.equal(second.ok, false)
    assert.match(second.error!, /already in progress/)
    assert.equal((await first).ok, true)
    assert.equal(host.callsOf('terminal.sendText').length, 1)
    await worker.deactivate()

    const failing = makeHost({ 'terminal.sendText': () => { throw hostError('action_failed', 'terminal gone') } })
    const worker2 = await mountWorker(main, { host: failing })
    const note2 = await worker2.request('note.create', { body: 'x' })
    const res2 = await worker2.request('agent.dispatch', { noteId: note2.note.id!, prompt: 'x', mode: 'existing-agent', workspaceId: 'ws-current', terminalId: 't1' })
    assert.equal(res2.ok, false)
    assert.match(res2.error!, /terminal gone/)
    const after = await worker2.request('notes.get')
    assert.equal(after.notes.find((n: any) => n.id === note2.note.id!)?.body, 'x')
    await worker2.deactivate()
  })

  test('dispatch to a terminal that is not an agent anymore fails safely', async () => {
    const host = makeHost({
      'agents.list': { agents: [] }
    })
    const worker = await mountWorker(main, { host })
    const note = await worker.request('note.create', { body: 'x' })
    const res = await worker.request('agent.dispatch', { noteId: note.note.id!, prompt: 'x', mode: 'existing-agent', workspaceId: 'ws-current', terminalId: 't-gone' })
    assert.equal(res.ok, false)
    assert.match(res.error!, /no longer running/)
    assert.equal(host.callsOf('terminal.sendText').length, 0)
    await worker.deactivate()
  })
})

describe('storage settings', () => {
  test('setDir validates and refuses a relative path', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const res = await worker.request('storage.setDir', { dir: 'relative/path', create: false })
    assert.match(res.message ?? '', /absolute/)
    await worker.deactivate()
  })

  test('setDir to a missing folder without create reports missing-dir', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const missing = path.join(root, 'nope')
    const res = await worker.request('storage.setDir', { dir: missing, create: false })
    assert.equal(res.state.status, 'missing-dir')
    assert.equal(fs.existsSync(missing), false)
    await worker.deactivate()
  })

  test('setDir with create makes the folder and switches', async () => {
    const host = makeHost()
    const worker = await mountWorker(main, { host })
    const target = path.join(root, 'new-notes')
    const res = await worker.request('storage.setDir', { dir: target, create: true })
    assert.equal(res.state.status, 'ok')
    assert.ok(fs.existsSync(path.join(target, 'notes')))
    const status = await worker.request('storage.status')
    assert.equal(status.state.dir, target)
    await worker.deactivate()
  })

  test('setDir with empty string resets to default notes folder, not homedir', async () => {
    const prevUserData = process.env.ORCA_USER_DATA_PATH
    const fakeUserData = path.join(root, 'orca-user-data')
    process.env.ORCA_USER_DATA_PATH = fakeUserData
    try {
      const host = makeHost()
      const worker = await mountWorker(main, { host })
      const res = await worker.request('storage.setDir', { dir: '', create: false })
      assert.equal(res.state.status, 'ok')
      assert.equal(res.state.dir, path.join(fakeUserData, 'plugins-data', 'post-it', 'notes'))
      assert.notEqual(res.state.dir, os.homedir())
      await worker.deactivate()
    } finally {
      if (prevUserData === undefined) delete process.env.ORCA_USER_DATA_PATH
      else process.env.ORCA_USER_DATA_PATH = prevUserData
    }
  })
})
