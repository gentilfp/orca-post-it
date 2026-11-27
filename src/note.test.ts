// Domain logic tests: model, validation, search/filter/ordering, prompts, links, remotes.
import { describe, test, assert } from 'orca/testing'
import {
  applyPatch,
  buildPrompt,
  computeReorder,
  createNote,
  createUuid,
  findLinks,
  isEmptyNote,
  matchesSearch,
  noteMatchesProject,
  orderForNewSectionMember,
  sectionOf,
  sortNotes,
  validateNote,
  applyFilter
} from './note'
import { normalizeRemote } from './orca'
import type { Note } from './types'

const now = 1_700_000_000_000
let seq = 0
function mk(partial: Partial<Note> = {}): Note {
  seq += 1
  return {
    v: 1,
    id: `n${seq}`,
    title: '',
    body: '',
    color: 'default',
    pinned: false,
    state: 'active',
    order: seq,
    association: { project: null, workspace: null },
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    trashedAt: null,
    origin: 'test',
    ...partial
  }
}

describe('createNote / validateNote', () => {
  test('creates body-only, title-only, and combined notes', () => {
    const a = createNote({ body: 'hello' }, { id: createUuid(() => 0.5), now, seq: 1, origin: 't' })
    assert.equal(a.title, '')
    assert.equal(a.body, 'hello')
    assert.equal(a.state, 'active')
    assert.equal(a.color, 'default')
    const b = createNote({ title: 'T' }, { id: 'x1', now, seq: 2 })
    assert.equal(b.title, 'T')
    assert.equal(b.body, '')
    const c = createNote({ title: 'T', body: 'B', color: 'blue', pinned: true }, { id: 'x2', now, seq: 3 })
    assert.equal(c.color, 'blue')
    assert.equal(c.pinned, true)
  })

  test('discards nothing: empty detection is explicit', () => {
    assert.ok(isEmptyNote('', ''))
    assert.ok(isEmptyNote('  ', '\n\t '))
    assert.ok(!isEmptyNote('', 'x'))
    assert.ok(!isEmptyNote('x', ''))
  })

  test('validateNote accepts a stored note and rejects junk', () => {
    const n = mk({ id: 'abc-123_X', body: 'hi' })
    assert.deepEqual(validateNote(JSON.parse(JSON.stringify(n)), { now }), n)
    assert.equal(validateNote({ id: '../evil' }, { now }), null)
    assert.equal(validateNote('nope', { now }), null)
    assert.equal(validateNote({ id: 'ok', v: 99 }, { now }), null) // from a newer version
    const coerced = validateNote({ id: 'ok', title: 5, body: 'x', color: 'nope', state: 'weird' }, { now })
    assert.equal(coerced?.title, '')
    assert.equal(coerced?.color, 'default')
    assert.equal(coerced?.state, 'active')
  })

  test('applyPatch preserves multiline text and does not reorder', () => {
    const n = mk({ order: 7, body: 'a' })
    const next = applyPatch(n, { body: 'line1\n\n  line2\tend' }, now + 5, 'test')
    assert.equal(next.body, 'line1\n\n  line2\tend')
    assert.equal(next.order, 7)
    assert.equal(next.updatedAt, now + 5)
  })

  test('lifecycle patch sets and clears timestamps', () => {
    let n = mk()
    n = applyPatch(n, { state: 'archived' }, now + 1)
    assert.equal(n.state, 'archived')
    assert.equal(n.archivedAt, now + 1)
    n = applyPatch(n, { state: 'trashed' }, now + 2)
    assert.equal(n.trashedAt, now + 2)
    n = applyPatch(n, { state: 'active' }, now + 3)
    assert.equal(n.state, 'active')
    assert.equal(n.archivedAt, null)
    assert.equal(n.trashedAt, null)
  })
})

describe('prompt building', () => {
  test('title and body are joined with a blank line, verbatim', () => {
    assert.equal(buildPrompt(mk({ title: 'Review PR #142', body: 'Check\n\nthe merge.' })), 'Review PR #142\n\nCheck\n\nthe merge.')
    assert.equal(buildPrompt(mk({ title: 'Only title' })), 'Only title')
    assert.equal(buildPrompt(mk({ body: 'Only body' })), 'Only body')
    assert.equal(buildPrompt(mk({ title: '  ', body: 'b' })), 'b')
  })
})

describe('links', () => {
  test('finds http(s) URLs and trims trailing punctuation', () => {
    const links = findLinks('see https://github.com/a/b/pull/142. and http://x.test/y, ok')
    assert.deepEqual(links.map((l) => l.url), ['https://github.com/a/b/pull/142', 'http://x.test/y'])
    assert.equal(findLinks('no links here')[0], undefined)
    assert.equal(findLinks('javascript:alert(1)').length, 0)
  })
})

describe('search and filters', () => {
  const project = { id: 'github:a/b', remote: 'github.com/a/b', path: '/repos/b' }
  test('search is case-insensitive across title, body and association names', () => {
    const n = mk({
      title: 'Review PR',
      body: 'check the diff',
      association: { project: { id: 'p1', name: 'Notae-App', remote: null }, workspace: { id: 'w1', name: 'main', branch: 'main' } }
    })
    assert.ok(matchesSearch(n, 'pr'))
    assert.ok(matchesSearch(n, 'DIFF'))
    assert.ok(matchesSearch(n, 'notae'))
    assert.ok(matchesSearch(n, 'main'))
    assert.ok(!matchesSearch(n, 'zzz'))
  })
  test('project filter matches by id, remote or path; none filter', () => {
    const n = mk({ association: { project: { id: 'other', name: 'x', remote: 'github.com/a/b', path: '/x' }, workspace: null } })
    assert.ok(noteMatchesProject(n, project))
    assert.ok(applyFilter(n, 'project', project))
    assert.ok(!applyFilter(n, 'none', project))
    const global = mk()
    assert.ok(applyFilter(global, 'none', project))
    assert.ok(!applyFilter(global, 'project', project))
    assert.ok(applyFilter(global, 'all', null))
  })
})

describe('ordering', () => {
  test('pinned first, then manual order', () => {
    const a = mk({ id: 'a', pinned: false, order: 2 })
    const b = mk({ id: 'b', pinned: true, order: 9 })
    const c = mk({ id: 'c', pinned: false, order: 1 })
    assert.deepEqual(sortNotes([a, b, c]).map((n) => n.id), ['b', 'c', 'a'])
  })
  test('reorder moves a card and renormalizes the section', () => {
    const notes = [mk({ id: 'a', order: 1 }), mk({ id: 'b', order: 2 }), mk({ id: 'c', order: 3 })]
    const map = computeReorder(notes, 'c', 'a')
    assert.deepEqual(Object.fromEntries(map), { c: 1, a: 2, b: 3 })
    const toEnd = computeReorder(notes, 'a', null)
    assert.deepEqual(Object.fromEntries(toEnd), { b: 1, c: 2, a: 3 })
  })
  test('pinning places the note at the beginning of the new section', () => {
    const pinned = [mk({ id: 'p1', pinned: true, order: 5 })]
    assert.equal(orderForNewSectionMember(pinned), 4)
    assert.equal(orderForNewSectionMember([]), 0)
    assert.equal(sectionOf(mk({ pinned: true })), 'pinned')
  })
})

describe('normalizeRemote', () => {
  test('normalizes common remote URL shapes', () => {
    assert.equal(normalizeRemote('https://github.com/Owner/Repo.git'), 'github.com/owner/repo')
    assert.equal(normalizeRemote('git@github.com:Owner/Repo.git'), 'github.com/owner/repo')
    assert.equal(normalizeRemote('ssh://git@gitlab.com/group/sub/repo'), 'gitlab.com/group/sub/repo')
    assert.equal(normalizeRemote(''), null)
  })
})
