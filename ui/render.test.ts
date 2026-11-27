// Render tests: escaping (note content is untrusted), linkification, filtering, board HTML.
import { describe, test, assert } from 'orca/testing'
import { esc, linkify, noteCardHtml, boardHtml, swatchesHtml, visibleNotes, type RenderCtx } from './render'
import type { Note } from '../src/types'

let n = 0
function mk(partial: Partial<Note> = {}): Note {
  n += 1
  return {
    v: 1, id: `id-${n}`, title: '', body: '', color: 'default', pinned: false, state: 'active',
    order: n, association: { project: null, workspace: null }, createdAt: 1, updatedAt: 1, origin: 't', ...partial
  }
}

const ctx: RenderCtx = {
  view: 'panel', viewMode: 'notes', filter: 'all', query: '', layout: 'cards',
  context: null, storage: null, searching: false, currentProject: null
}

describe('escaping and links', () => {
  test('esc neutralizes HTML', () => {
    assert.equal(esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;')
    assert.equal(esc('"\''), '&quot;&#39;')
  })
  test('linkify escapes text and only links http(s)', () => {
    const out = linkify('a <b> https://example.com/x?y=1. done')
    assert.ok(out.includes('&lt;b&gt;'))
    assert.ok(out.includes('<a data-href="https://example.com/x?y=1"'))
    assert.ok(!out.includes('data-href="https://example.com/x?y=1."'))
    assert.ok(!linkify('javascript:alert(1)').includes('<a'))
  })
  test('note card never injects note content as HTML', () => {
    const evil = mk({ title: '<script>alert(1)</script>', body: '<b>bold</b> https://ok.example/x' })
    const html = noteCardHtml(evil, ctx)
    assert.ok(!html.includes('<script>'))
    assert.ok(html.includes('&lt;script&gt;'))
    assert.ok(html.includes('&lt;b&gt;bold&lt;/b&gt;'))
    assert.ok(html.includes('data-href="https://ok.example/x"'))
  })
})

describe('visibleNotes', () => {
  test('filters by lifecycle, query and project', () => {
    const project = { id: 'p1', remote: null, path: '/x' }
    const notes = [
      mk({ body: 'alpha', state: 'active' }),
      mk({ body: 'beta', state: 'archived' }),
      mk({ body: 'alpha archived', state: 'archived' }),
      mk({ body: 'gamma', state: 'trashed' }),
      mk({ body: 'alpha proj', state: 'active', association: { project: { id: 'p1', name: 'X' }, workspace: null } })
    ]
    const all = visibleNotes(notes, { ...ctx, viewMode: 'notes' })
    assert.deepEqual(all.map((x) => x.body), ['alpha', 'alpha proj'])
    const searched = visibleNotes(notes, { ...ctx, viewMode: 'archive', query: 'ALPHA' })
    assert.deepEqual(searched.map((x) => x.body), ['alpha archived'])
    const byProject = visibleNotes(notes, { ...ctx, filter: 'project', currentProject: project })
    assert.deepEqual(byProject.map((x) => x.body), ['alpha proj'])
    const none = visibleNotes(notes, { ...ctx, filter: 'none', currentProject: project })
    assert.deepEqual(none.map((x) => x.body), ['alpha'])
    const trash = visibleNotes(notes, { ...ctx, viewMode: 'trash' })
    assert.deepEqual(trash.map((x) => x.body), ['gamma'])
  })
})

describe('board html', () => {
  test('pinned section comes first and headings hide when empty', () => {
    const pinned = mk({ body: 'p', pinned: true, order: 1 })
    const other = mk({ body: 'o', order: 2 })
    const html = boardHtml([other, pinned], ctx, () => ({ projectAvailable: true, workspaceAvailable: true }))
    assert.ok(html.indexOf('Pinned') < html.indexOf('Others'))
    const onlyOthers = boardHtml([other], ctx, () => ({ projectAvailable: true, workspaceAvailable: true }))
    assert.ok(!onlyOthers.includes('Pinned'))
  })
  test('empty states', () => {
    assert.ok(boardHtml([], ctx, () => ({ projectAvailable: true, workspaceAvailable: true })).includes('No notes yet'))
    const trashCtx = { ...ctx, viewMode: 'trash' as const }
    assert.ok(boardHtml([], trashCtx, () => ({ projectAvailable: true, workspaceAvailable: true })).includes('Trash is empty'))
  })
  test('trash cards offer restore and delete-forever only', () => {
    const n = mk({ state: 'trashed' })
    const html = noteCardHtml(n, { ...ctx, viewMode: 'trash' }, { projectAvailable: true, workspaceAvailable: true })
    assert.ok(html.includes('data-act="restore"'))
    assert.ok(html.includes('data-act="destroy"'))
    assert.ok(!html.includes('data-act="archive"'))
  })
  test('swatches mark the current color', () => {
    const html = swatchesHtml('blue')
    assert.match(html, /aria-checked="true"[^>]*data-color="blue"|data-color="blue"[^>]*aria-checked="true"/)
    assert.equal((html.match(/aria-checked="true"/g) ?? []).length, 1)
    assert.ok(html.includes('data-color="yellow"'))
  })
  test('association chip renders project and workspace, flags unavailable', () => {
    const n = mk({ association: { project: { id: 'p', name: 'Alpha' }, workspace: { id: 'w', name: 'main', branch: 'main' } } })
    const html = noteCardHtml(n, ctx, { projectAvailable: false, workspaceAvailable: false })
    assert.ok(html.includes('Alpha'))
    assert.ok(html.includes('main'))
    assert.ok(html.includes('unavailable'))
    const none = noteCardHtml(mk(), ctx, { projectAvailable: true, workspaceAvailable: true })
    assert.ok(!none.includes('pi-chip'))
  })
})
