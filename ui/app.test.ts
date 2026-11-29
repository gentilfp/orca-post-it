// UI integration tests: run the real panel module in jsdom with a mocked window.orca,
// and drive it with DOM events — composer, cards, dialogs, send picker.
import { describe, test, assert, beforeEach } from 'orca/testing'
import { JSDOM } from 'jsdom'
import type { Note } from '../src/types'

// ---------------------------------------------------------------- fake host/worker

interface FakeWorker {
  notes: Note[]
  requests: { name: string; input: unknown }[]
  handlers: Record<string, (input: any) => unknown>
}

function makeFakeOrca(worker: FakeWorker) {
  const listeners: Record<string, ((payload: unknown) => void)[]> = {}
  const storageData: Record<string, unknown> = {}
  const storageListeners: ((change: { key: string }) => void)[] = []
  const orca = {
    plugin: {
      request: async (name: string, input?: unknown) => {
        worker.requests.push({ name, input })
        const handler = worker.handlers[name]
        if (!handler) throw Object.assign(new Error(`unknown_method: ${name}`), { code: 'unknown_method' })
        return handler(input)
      },
      on: (event: string, handler: (payload: unknown) => void) => {
        ;(listeners[event] ??= []).push(handler)
        return { dispose: () => {} }
      }
    },
    storage: {
      get: async (key: string) => storageData[key] ?? null,
      set: async (key: string, value: unknown) => {
        storageData[key] = value
        for (const l of storageListeners) l({ key })
      },
      delete: async (key: string) => { delete storageData[key] },
      keys: async () => Object.keys(storageData),
      onDidChange: (l: (change: { key: string }) => void) => {
        storageListeners.push(l)
        return { dispose: () => {} }
      }
    },
    settings: {
      get: async (key?: string) => (key ? ({ layout: 'cards' } as Record<string, unknown>)[key] : { layout: 'cards' }),
      set: async () => {}
    },
    on: (event: string, handler: (payload: unknown) => void) => {
      ;(listeners[event] ??= []).push(handler)
      return { dispose: () => {} }
    },
    shell: { openExternal: async () => ({ opened: true }) },
    document: { get: async () => ({ version: 1, readOnly: false, content: { kind: 'text', text: '' } }) },
    emit(event: string, payload: unknown) {
      for (const l of listeners[event] ?? []) l(payload)
    }
  }
  return { orca, storageData }
}

function makeWorker(): FakeWorker {
  const worker: FakeWorker = { notes: [], requests: [], handlers: {} }
  let seq = 0
  const mk = (partial: Partial<Note>): Note => ({
    v: 1, id: `n${++seq}`, title: '', body: '', color: 'default', pinned: false, state: 'active',
    order: seq, association: { project: null, workspace: null }, createdAt: 1, updatedAt: 1, origin: 't', ...partial
  })
  worker.handlers['notes.get'] = () => ({ notes: worker.notes, rev: 1, storage: { status: 'ok', dir: '/tmp/x', conflicts: 0 } })
  worker.handlers['note.create'] = (input: any) => {
    const note = mk({ title: input?.title ?? '', body: input?.body ?? '', association: input?.association ?? null })
    worker.notes.push(note)
    return { note }
  }
  worker.handlers['note.update'] = (input: any) => {
    const n = worker.notes.find((x) => x.id === input.id)
    if (!n) return { note: null }
    Object.assign(n, input.patch)
    return { note: n }
  }
  worker.handlers['note.delete'] = (input: any) => {
    const n = worker.notes.find((x) => x.id === input.id)
    if (n) n.state = 'trashed'
    return { note: n ?? null }
  }
  worker.handlers['note.restore'] = (input: any) => {
    const n = worker.notes.find((x) => x.id === input.id)
    if (n) n.state = 'active'
    return { note: n ?? null }
  }
  worker.handlers['note.destroy'] = (input: any) => {
    worker.notes = worker.notes.filter((x) => x.id !== input.id)
    return { ok: true }
  }
  worker.handlers['note.duplicate'] = (input: any) => {
    const n = worker.notes.find((x) => x.id === input.id)
    const copy = n ? mk({ title: n.title, body: n.body, color: n.color }) : null
    if (copy) worker.notes.push(copy)
    return { note: copy }
  }
  worker.handlers['note.reorder'] = () => ({ ok: true })
  worker.handlers['context.get'] = () => ({
    current: { workspaceId: 'ws-1', branch: 'main', displayName: 'main', terminals: [] },
    projects: [{ id: 'p1', name: 'alpha', kind: 'git', hostId: 'local', path: '/repos/alpha', remote: 'github.com/a/alpha' }],
    workspaces: [{ id: 'ws-1', kind: 'worktree', name: 'main', projectId: 'p1', path: '/repos/alpha', branch: 'main', hostId: 'local', projectName: 'alpha' }],
    suggestedAssociation: { project: { id: 'p1', name: 'alpha' }, workspace: { id: 'ws-1', name: 'main', branch: 'main', projectId: 'p1' } }
  })
  worker.handlers['agents.get'] = () => ({
    agents: [{ terminalId: 't1', title: 'Codex', agent: 'codex', state: 'waiting', stateStartedAt: 1, sessionId: 's1', task: null }],
    sessions: [],
    workspace: { id: 'ws-1', kind: 'worktree', name: 'main', projectId: 'p1', path: '/repos/alpha', branch: 'main', hostId: 'local' }
  })
  worker.handlers['agent.suggest'] = () => ({ workspaceId: 'ws-1', projectId: 'p1', reason: 'current worktree' })
  worker.handlers['agent.dispatch'] = (input: any) => ({ ok: true, terminalId: 't1', summary: `Sent (${input.mode})` })
  worker.handlers['storage.status'] = () => ({ state: { status: 'ok', dir: '/tmp/x', conflicts: 0 } })
  worker.handlers['storage.setDir'] = () => ({ state: { status: 'ok', dir: '/tmp/x', conflicts: 0 } })
  worker.handlers['storage.refresh'] = () => ({ state: { status: 'ok', dir: '/tmp/x', conflicts: 0 }, changed: false })
  worker.handlers['ui.consumeNewNote'] = () => ({ pending: false })
  return worker
}

// ---------------------------------------------------------------- DOM setup

async function bootApp() {
  const dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', { url: 'https://plugin.local/' })
  const g = globalThis as any
  g.window = dom.window
  g.document = dom.window.document
  Object.defineProperty(g, 'navigator', { value: dom.window.navigator, configurable: true })
  g.HTMLElement = dom.window.HTMLElement
  g.HTMLInputElement = dom.window.HTMLInputElement
  g.HTMLTextAreaElement = dom.window.HTMLTextAreaElement
  g.HTMLSelectElement = dom.window.HTMLSelectElement
  g.HTMLDialogElement = dom.window.HTMLDialogElement
  g.MouseEvent = dom.window.MouseEvent
  g.DragEvent = dom.window.DragEvent ?? dom.window.MouseEvent
  g.getComputedStyle = dom.window.getComputedStyle
  if (!g.HTMLDialogElement.prototype.showModal) {
    g.HTMLDialogElement.prototype.showModal = function (this: any) { this.open = true }
    g.HTMLDialogElement.prototype.close = function (this: any) { this.open = false }
  }
  const worker = makeWorker()
  const { orca } = makeFakeOrca(worker)
  g.window.orca = orca
  const app = await import('./app')
  app.start('panel')
  await sleep(50)
  return { dom, worker, orca, app }
}

function click(el: Element): void {
  el.dispatchEvent(new (globalThis as any).window.MouseEvent('click', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }))
}

function input(el: Element, value: string): void {
  const w = (globalThis as any).window
  if (el instanceof w.HTMLTextAreaElement || el instanceof w.HTMLInputElement) (el as HTMLTextAreaElement).value = value
  el.dispatchEvent(new w.Event('input', { bubbles: true }))
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** One app boot for the whole file: app.ts captures window.orca at import time. */
let C: Awaited<ReturnType<typeof bootApp>> | null = null
async function bootOnce() {
  if (!C) C = await bootApp()
  return C
}
async function resetBoard() {
  const c = await bootOnce()
  const doc = (globalThis as any).document
  const win = (globalThis as any).window
  c.worker.notes = []
  c.worker.requests = []
  // dismiss any open dialog/popover, reset search, view and filter
  doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  const search = doc.querySelector('[data-act="search"]')
  if (search) {
    ;(search as HTMLInputElement).value = ''
    search.dispatchEvent(new win.Event('input', { bubbles: true }))
  }
  const viewNotes = doc.querySelector('[data-act="view"][data-view="notes"]')
  if (viewNotes && viewNotes.getAttribute('aria-pressed') !== 'true') click(viewNotes)
  const filterAll = doc.querySelector('[data-act="filter"][data-filter="all"]')
  if (filterAll && filterAll.getAttribute('aria-pressed') !== 'true') click(filterAll)
  await c.orca.storage.set('notes.rev', Date.now())
  await sleep(300)
}

const $ = (sel: string): Element | null => (globalThis as any).document.querySelector(sel)
const $$ = (sel: string): Element[] => [...(globalThis as any).document.querySelectorAll(sel)]

// ---------------------------------------------------------------- tests

describe('panel UI in jsdom', () => {
  test('composer creates a note with the current worktree association', async () => {
    await resetBoard()
    const { worker, dom } = C!
    const placeholder = $('[data-act="new-note"]')
    assert.ok(placeholder, 'composer placeholder rendered')
    click(placeholder!)
    await sleep(30)
    const body = $('[data-composer] textarea.pi-body') as any
    assert.ok(body, 'composer expanded with body field')
    input(body, 'hello from the UI\nsecond line')
    await sleep(500) // debounce
    const create = worker.requests.find((r) => r.name === 'note.create')
    assert.ok(create, 'note.create was requested')
    assert.equal((create!.input as any).body, 'hello from the UI\nsecond line')
    assert.equal((create!.input as any).association.workspace.id, 'ws-1')
    assert.equal(worker.notes.length, 1)
    // clicking outside finalizes and closes the composer
    click(dom.window.document.body)
    await sleep(30)
    assert.ok(!$('[data-composer]'), 'composer closed after outside click')
    assert.ok($('.note'), 'note card rendered on the board')
  })

  test('composer can clear the current project association to create a global note', async () => {
    await resetBoard()
    const { worker, dom } = C!
    click($('[data-act="new-note"]')!)
    await sleep(30)
    const clearBtn = $('[data-act="composer-assoc-clear"]')
    assert.ok(clearBtn, 'clear project button rendered in composer')
    click(clearBtn!)
    await sleep(20)
    assert.ok($('[data-act="composer-assoc-pick"]'), 'project picker button rendered after clearing')
    const body = $('[data-composer] textarea.pi-body') as any
    input(body, 'global note')
    await sleep(500)
    const create = worker.requests.find((r) => r.name === 'note.create')
    assert.ok(create, 'note.create was requested')
    assert.deepEqual((create!.input as any).association, { project: null, workspace: null })
    click(dom.window.document.body)
    await sleep(30)
  })

  test('empty composer draft is discarded, no note created', async () => {
    await resetBoard()
    const { worker } = C!
    click($('[data-act="new-note"]')!)
    await sleep(30)
    click((globalThis as any).document.body)
    await sleep(500)
    assert.equal(worker.requests.filter((r) => r.name === 'note.create').length, 0)
    assert.equal(worker.notes.length, 0)
  })

  test('card actions: pin, color, archive, delete-undo, send dialog', async () => {
    await resetBoard()
    const { worker } = C!
    // seed a note directly through the fake worker handler
    worker.handlers['note.create']!({ body: 'card test', title: 'T1' })
    // trigger a re-render via notes.changed event
    const note = worker.notes[0]
    await C!.orca.storage.set('notes.rev', Date.now())
    await sleep(300)
    const card = $(`.note[data-id="${note.id}"]`)
    assert.ok(card, 'card rendered')
    // pin
    click(card!.querySelector('[data-act="pin"]')!)
    await sleep(30)
    assert.equal(worker.notes[0].pinned, true)
    // color popover (re-query: the board re-rendered after pinning)
    click($(`[data-id="${note.id}"] [data-act="color"]`)!)
    await sleep(20)
    const swatch = $('[data-act="color-set"][data-color="green"]')
    assert.ok(swatch, 'palette popover rendered')
    click(swatch!)
    await sleep(30)
    assert.equal(worker.notes[0].color, 'green')
    // archive
    click($(`[data-id="${note.id}"] [data-act="archive"]`)!)
    await sleep(30)
    assert.equal(worker.notes[0].state, 'archived')
    // back to notes view, delete with undo toast
    click($('[data-act="view"][data-view="notes"]')!)
    await sleep(30)
    // note is archived now; switch to archive view
    click($('[data-act="view"][data-view="archive"]')!)
    await sleep(30)
    const card2 = $(`.note[data-id="${note.id}"]`)
    assert.ok(card2)
    click(card2!.querySelector('[data-act="more"]')!)
    await sleep(20)
    click($('.pi-pop [data-act="delete"]')!)
    await sleep(30)
    assert.equal(worker.notes[0].state, 'trashed')
    const undo = $('.pi-toast button')
    assert.ok(undo, 'undo toast shown')
    click(undo!)
    await sleep(30)
    assert.equal(worker.notes[0].state, 'active')
  })

  test('send dialog dispatches with the note prompt', async () => {
    await resetBoard()
    const { worker } = C!
    worker.handlers['note.create']!({ title: 'Send me', body: 'do the thing' })
    await C!.orca.storage.set('notes.rev', Date.now())
    await sleep(300)
    const note = worker.notes[0]
    const card = $(`.note[data-id="${note.id}"]`)
    click(card!.querySelector('[data-act="send"]')!)
    await sleep(100)
    const dlg = $('dialog')
    assert.ok(dlg, 'send dialog opened')
    const prompt = dlg!.querySelector('[data-send="prompt"]') as HTMLTextAreaElement
    assert.equal(prompt.value, 'Send me\n\ndo the thing')
    click(dlg!.querySelector('[data-act="send-run"]')!)
    await sleep(100)
    const dispatch = worker.requests.find((r) => r.name === 'agent.dispatch')
    assert.ok(dispatch, 'agent.dispatch requested')
    assert.equal((dispatch!.input as any).prompt, 'Send me\n\ndo the thing')
    assert.equal((dispatch!.input as any).mode, 'existing-agent')
    assert.equal((dispatch!.input as any).terminalId, 't1')
    assert.equal((dispatch!.input as any).workspaceId, 'ws-1')
    // note unchanged by dispatch
    assert.equal(worker.notes[0].body, 'do the thing')
    assert.equal(worker.notes[0].state, 'active')
  })

  test('search filters the board; links open externally', async () => {
    await resetBoard()
    const { worker, orca } = C!
    worker.handlers['note.create']!({ body: 'apple pie https://example.com/recipe' })
    worker.handlers['note.create']!({ body: 'banana bread' })
    await C!.orca.storage.set('notes.rev', Date.now())
    await sleep(300)
    assert.equal($$('.note').length, 2)
    input($('[data-act="search"]')!, 'apple')
    await sleep(30)
    assert.equal($$('.note').length, 1)
    const link = $('a[data-href="https://example.com/recipe"]')
    assert.ok(link, 'link rendered')
    let opened = ''
    ;(globalThis as any).window.orca.shell.openExternal = async (url: string) => { opened = url; return { opened: true } }
    click(link!)
    await sleep(20)
    assert.equal(opened, 'https://example.com/recipe')
    void orca
  })

  test('XSS attempt in note content stays text', async () => {
    await resetBoard()
    const { worker } = C!
    worker.handlers['note.create']!({ body: '<img src=x onerror=alert(1)>' })
    await C!.orca.storage.set('notes.rev', Date.now())
    await sleep(300)
    assert.equal((globalThis as any).document.querySelectorAll('.note img').length, 0)
    assert.ok($('.note .note-body')!.textContent!.includes('<img src=x'))
  })

  test('edit dialog returns cleanly after canceling project picker and closes popover on menu actions', async () => {
    await resetBoard()
    const { worker } = C!
    worker.handlers['note.create']!({ title: 'Edit me', body: 'original' })
    await C!.orca.storage.set('notes.rev', Date.now())
    await sleep(300)
    const note = worker.notes[0]
    // Open more menu and click duplicate -> popover must close
    click($(`.note[data-id="${note.id}"] [data-act="more"]`)!)
    await sleep(20)
    assert.ok($('.pi-pop'), 'more menu opened')
    click($('.pi-pop [data-act="duplicate"]')!)
    await sleep(30)
    assert.ok(!$('.pi-pop'), 'more menu closed after action')
    // Open edit dialog -> open project/worktree dialog -> cancel -> edit dialog returns
    click($(`.note[data-id="${note.id}"]`)!)
    await sleep(20)
    assert.ok($('dialog input.pi-title'), 'edit dialog opened')
    click($('dialog [data-act="assoc"]')!)
    await sleep(20)
    assert.ok($('dialog [data-assoc="project"]'), 'assoc dialog opened')
    click($('dialog [data-act="dlg-close"]')!)
    await sleep(20)
    assert.ok($('dialog input.pi-title'), 'edit dialog re-opened after closing assoc dialog')
  })
})
