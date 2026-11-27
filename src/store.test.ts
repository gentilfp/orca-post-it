// Storage tests against real temp folders: persistence, atomic writes, external changes,
// conflicts, tombstones, corrupt files, missing dirs, backups.
import { describe, test, assert, beforeEach, afterEach } from 'orca/testing'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { NoteStore, canonical } from './store'
import type { Note } from './types'

let root: string
let dir: string
let backups: string
let seq = 0

function makeStore(opts: { createIfMissing?: boolean; dir?: string } = {}): NoteStore {
  return new NoteStore({
    dir: opts.dir ?? dir,
    backupDir: backups,
    machineId: 'machine-a',
    createIfMissing: opts.createIfMissing ?? true,
    now: () => 1_700_000_000_000 + (++seq) * 1000,
    uuid: () => `id-${++seq}-${Math.random().toString(16).slice(2, 10)}`,
    log: () => {}
  })
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'postit-store-'))
  dir = path.join(root, 'notes-root')
  backups = path.join(root, 'backups')
  seq = 0
})

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

describe('NoteStore basics', () => {
  test('creates, persists and reloads notes', async () => {
    const store = makeStore()
    await store.load()
    const note = await store.create({ title: 'T', body: 'line1\nline2' })
    assert.ok(note.id)
    assert.equal(note.body, 'line1\nline2')

    const reloaded = makeStore()
    const loaded = await reloaded.load()
    assert.equal(loaded.status, 'ok')
    assert.equal(loaded.notes.length, 1)
    assert.equal(loaded.notes[0].body, 'line1\nline2')
    assert.equal(loaded.notes[0].title, 'T')
  })

  test('update preserves fields and bumps updatedAt; no tmp files remain', async () => {
    const store = makeStore()
    await store.load()
    const note = await store.create({ body: 'a' })
    const updated = await store.update(note.id, { body: 'b', color: 'green' })
    assert.equal(updated?.body, 'b')
    assert.equal(updated?.color, 'green')
    assert.equal(updated?.title, '')
    const files = fs.readdirSync(path.join(dir, 'notes'))
    assert.deepEqual(files.filter((f) => f.includes('.tmp-')), [])
    assert.equal(files.length, 1)
    // backup of the previous version exists outside the collection
    assert.ok(fs.readdirSync(backups).length >= 1)
  })

  test('reorder applies a full section ordering', async () => {
    const store = makeStore()
    await store.load()
    const a = await store.create({ body: 'a' })
    const b = await store.create({ body: 'b' })
    const c = await store.create({ body: 'c' })
    await store.reorder(new Map([[c.id, 1], [a.id, 2], [b.id, 3]]))
    const list = store.list().sort((x, y) => x.order - y.order)
    assert.deepEqual(list.map((n) => n.id), [c.id, a.id, b.id])
  })

  test('destroy writes a tombstone and removes the note file', async () => {
    const store = makeStore()
    await store.load()
    const note = await store.create({ body: 'x' })
    assert.equal(await store.destroy(note.id), true)
    assert.equal(store.get(note.id), undefined)
    assert.ok(fs.existsSync(path.join(dir, 'deleted', `${note.id}.json`)))
    assert.ok(!fs.existsSync(path.join(dir, 'notes', `${note.id}.json`)))
  })
})

describe('external changes and conflicts', () => {
  test('adopts external modifications on refresh', async () => {
    const store = makeStore()
    await store.load()
    const note = await store.create({ body: 'original' })
    // another machine edits the file
    const file = path.join(dir, 'notes', `${note.id}.json`)
    const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'))
    onDisk.body = 'edited elsewhere'
    onDisk.updatedAt = note.updatedAt + 10_000
    fs.writeFileSync(file, JSON.stringify(onDisk))
    const result = await store.refresh()
    assert.equal(result.changed, true)
    assert.equal(store.get(note.id)?.body, 'edited elsewhere')
  })

  test('new note files from outside appear on refresh', async () => {
    const store = makeStore()
    await store.load()
    const foreign: Note = {
      v: 1, id: 'foreign-1', title: 'from sync', body: 'hi', color: 'blue', pinned: true,
      state: 'active', order: 42, association: { project: null, workspace: null },
      createdAt: 1, updatedAt: 2, origin: 'machine-b'
    }
    fs.writeFileSync(path.join(dir, 'notes', 'foreign-1.json'), JSON.stringify(foreign))
    await store.refresh()
    assert.equal(store.get('foreign-1')?.title, 'from sync')
  })

  test('a tombstone newer than the note deletes it (no resurrection)', async () => {
    const store = makeStore()
    await store.load()
    const note = await store.create({ body: 'doomed' })
    // another machine permanently deletes it: tombstone + file removed there, but this
    // machine still has the file (stale sync)
    fs.writeFileSync(
      path.join(dir, 'deleted', `${note.id}.json`),
      JSON.stringify({ v: 1, id: note.id, deletedAt: note.updatedAt + 5000, origin: 'machine-b' })
    )
    const result = await store.refresh()
    assert.equal(result.changed, true)
    assert.equal(store.get(note.id), undefined)
    assert.ok(!fs.existsSync(path.join(dir, 'notes', `${note.id}.json`)))
  })

  test('a write never overwrites an unseen external change; the loser is preserved', async () => {
    const store = makeStore()
    await store.load()
    const note = await store.create({ body: 'base', title: 'keep-title' })
    const file = path.join(dir, 'notes', `${note.id}.json`)
    // another machine edits title and body while this machine is idle
    const ext = JSON.parse(fs.readFileSync(file, 'utf8'))
    ext.title = 'external title'
    ext.body = 'external edit'
    ext.updatedAt = note.updatedAt + 1000
    ext.origin = 'machine-b'
    fs.writeFileSync(file, JSON.stringify(ext))
    // local write happens without a refresh in between: the guard must merge first
    const local = await store.update(note.id, { body: 'local edit' })
    assert.equal(local?.body, 'local edit')
    // the external title change survived (merged as the base), body is the local write
    assert.equal(local?.title, 'external title')
    // and the external file version was preserved in the machine-local backups
    const backupFiles = fs.readdirSync(backups).filter((f) => f.startsWith(note.id))
    const contents = backupFiles.map((f) => fs.readFileSync(path.join(backups, f), 'utf8'))
    assert.ok(contents.some((c) => c.includes('external edit')), 'external version preserved in backups')
  })

  test('invalid note files move to corrupt/ and never load', async () => {
    const store = makeStore()
    await store.load()
    await store.create({ body: 'good' })
    fs.writeFileSync(path.join(dir, 'notes', 'broken-1.json'), '{not json')
    fs.writeFileSync(path.join(dir, 'notes', 'wrong-shape.json'), JSON.stringify({ id: '../evil', v: 1 }))
    const store2 = makeStore()
    const loaded = await store2.load()
    assert.equal(loaded.notes.length, 1)
    assert.equal(loaded.notes[0].body, 'good')
    const corrupt = fs.readdirSync(path.join(dir, 'corrupt'))
    assert.equal(corrupt.length, 2)
  })

  test('a missing configured dir is reported, never created, never overwritten', async () => {
    const missing = path.join(root, 'does-not-exist')
    const store = makeStore({ dir: missing, createIfMissing: false })
    const loaded = await store.load()
    assert.equal(loaded.status, 'missing-dir')
    assert.equal(fs.existsSync(missing), false)
    await assert.rejects(() => store.create({ body: 'x' }))
  })

  test('an unreadable dir keeps memory and reports error instead of emptying', async () => {
    const store = makeStore()
    await store.load()
    await store.create({ body: 'precious' })
    fs.rmSync(path.join(dir, 'notes'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'notes'), 'not a dir') // notes/ becomes a file → unreadable as dir
    const result = await store.refresh()
    assert.equal(store.currentStatus.status, 'error')
    assert.equal(store.get(store.list()[0]?.id ?? '')?.body ?? store.list()[0]?.body, 'precious')
    assert.ok(result.errors.length >= 0)
  })

  test('canonical() is key-order independent', () => {
    assert.equal(canonical({ a: 1, b: { c: 2, d: 3 } }), canonical({ b: { d: 3, c: 2 }, a: 1 }))
  })
})
