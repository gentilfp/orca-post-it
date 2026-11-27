# Architecture

```
┌──────────────┐  plugin.request / panels.post   ┌──────────────────────────────┐
│  ui/panel.ts │ ───────────────────────────────▶ │  src/worker.ts (trusted)     │ ──► orca.host.call(...)
│  (sidebar)   │ ◀─────────────────────────────── │  ├─ handlers (protocol.ts)   │      workspace/agents/terminals
│  ui/editor.ts│  + storage.onDidChange(rev)    │  ├─ events (workspace/agent) │
│  (board)     │                                 │  └─ NoteStore (src/store.ts) │ ──► notes folder on disk
└──────────────┘                                 │       notes/<uuid>.json      │      (per-note, atomic)
        ▲                                        │       deleted/<uuid>.json    │      tombstones
        └──────── shared UI: ui/app.ts ──────────┘       meta.json, conflicts/       │
                                                       └──────────────────────────────┘
```

## One authority, two views

- The **worker is the single writer** of the notes folder. Panels/editor never touch files or
  each other; they call `plugin.request(...)` and receive `notes.changed` posts (full list when
  ≤ ~200 KiB, else a `rev` bump that makes them re-request) plus a `notes.rev` storage key that
  wakes all frames through `storage.onDidChange`. This prevents simultaneous views from
  overwriting each other.
- `ui/app.ts` is one UI module started as `panel` (sidebar) or `board` (editor); layout adapts
  via CSS columns (single column narrow, masonry wide). View prefs (view/filter) live in
  `storage:own` (`ui.view`, `ui.filter`), the layout in the `layout` setting — both machine-local
  and shared.

## Data model (`src/types.ts`, schema `v:1`)

Note: `{ v, id (uuid), title, body, color (semantic id), pinned, state: active|archived|trashed,
order, association: { project?: {id,name,path,remote,hostId}, workspace?: {id,name,branch,path,
hostId,projectId} }, createdAt, updatedAt, archivedAt?, trashedAt?, origin (machine id) }`.
No task/agent status fields — dispatch is independent of the note lifecycle.

- Ordering: `order` per note; board sorts by `(pinned desc, order asc)`; reorder renormalizes the
  dragged section to 1..n; pin/unpin places the note at the start of its new section; new notes
  start at the start of their section; editing never touches `order`.
- Portability: associations store Orca ids **and** the normalized git remote + path; resolution
  on any machine matches by id → remote → path. Unresolvable refs are preserved and shown as
  *unavailable*.

## Persistence (`src/store.ts`)

- Layout: `<dir>/notes/<id>.json`, `<dir>/deleted/<id>.json` (tombstones), `<dir>/meta.json`
  (schema version, order sequence), `<dir>/conflicts/` (preserved losers), `<dir>/corrupt/`
  (invalid files, never loaded). Backups go to a **machine-local** dir outside the collection
  (`~/.postit/backups` by default), capped at 200 files.
- Writes: tmp file + `fsync` + rename (atomic). All writes serialized through a promise queue.
- Before every write, `guardNote(id)` merges any unseen external change to that file, so a
  write never clobbers another machine's edit; true concurrent edits are last-writer-wins by
  `(updatedAt, origin)` with the loser preserved in `conflicts/` (and the overwritten file in
  backups).
- External changes: `fs.watch` on the folder + a 3 s stat-poll + `refreshIfChanged()` on every
  read request + a manual refresh action + reload on panel open. Missing/unreadable configured
  folder → status `missing-dir`/`error`, in-memory data kept, writes refused, never an empty
  overwrite. Tombstones newer than a note delete it locally (no resurrection across machines).
- `storageDir` setting selects the folder (absolute path, `~` expanded); switching copies the
  collection into an empty target; the default is `~/.postit/notes`
  (`$ORCA_USER_DATA_PATH/plugins-data/post-it/notes` when Orca sets it — on 1.4.279 it did not,
  so the default resolved to `~/.postit/notes`).

## Agent handoff (`src/orca.ts` + worker `agent.dispatch`)

- Destination precedence: note's worktree → a worktree of its project → current worktree →
  explicit choice. Unavailable associated worktree → picker must choose a replacement.
- Modes: existing agent (`terminal.sendText` with `enter`, then `terminal.focus`), resume
  (`agent.resume` + sendText), new agent (`agent.launch` with prompt), new worktree
  (`workspace.create` with agent+prompt, `open: true`). Prompt = title + blank line + body,
  verbatim, user-editable in the picker; never rewritten. The note is never mutated; in-flight
  sends are de-duplicated per note+target; failures return `{ok:false, error}` and never claim
  success; success shows a toast + desktop notification.

## UI notes

- All note text is escaped (`esc`), links are `<a data-href>` opened via `shell.openExternal`
  from a real click (user-gesture rule). No markdown, no HTML interpretation of note content.
- Composer captures context when opened (not on save); Escape/outside-click finalizes; empty
  drafts discarded (with undo if a note was already created).
- Theme: `--orca-*` frame variables + `html.dark` palette pairs; reduced-motion respected;
  focus-visible rings; aria-labels on icon buttons; drag disabled while searching.
