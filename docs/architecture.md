# Architecture

```text
┌──────────────┐  plugin.request / panels.post   ┌──────────────────────────────┐
│  ui/panel.ts │ ───────────────────────────────▶ │  src/worker.ts (trusted)     │ ──► orca.host.call(...)
│  (sidebar)   │ ◀─────────────────────────────── │  ├─ handlers (protocol.ts)   │      workspace/agents/terminals
│  ui/app.ts   │  + storage.onDidChange(rev)     │  ├─ events (workspace/agent) │
└──────────────┘                                 │  └─ NoteStore (src/store.ts) │ ──► notes folder on disk
                                                 │       notes/<uuid>.json      │      (per-note, atomic)
                                                 │       deleted/<uuid>.json    │      tombstones
                                                 │       meta.json, conflicts/  │
                                                 └──────────────────────────────┘
```

## Single authority

- The **worker is the single writer** of the notes folder. The panel never touches files directly;
  it calls `plugin.request(...)` and receives `notes.changed` posts (full list when ≤ ~200 KiB,
  otherwise a `rev` bump that triggers a re-request) plus a `notes.rev` storage key that wakes the
  frame through `storage.onDidChange`.
- `ui/app.ts` adapts to sidebar width via CSS columns (single column narrow, multi-column wide) or
  switches to a compact list layout. View preferences (`ui.view`, `ui.filter`) live in
  `storage:own`; `layout` and `storageDir` live in `settings:own`.

## Data model (`src/types.ts`, schema `v:1`)

Note: `{ v, id (uuid), title, body, color (semantic id), pinned, state: active|archived|trashed,
order, association: { project?: {id,name,path,remote,hostId}, workspace?: {id,name,branch,path,
hostId,projectId} }, createdAt, updatedAt, archivedAt?, trashedAt?, origin (machine id) }`.
No task/agent status fields — dispatch is independent of the note lifecycle.

- Ordering: `order` per note; board sorts by `(pinned desc, order asc)`; reorder renormalizes the
  dragged section to `1..n`; pin/unpin places the note at the start of its new section; new and
  duplicated notes start at the start of their section; editing never touches `order`.
- Portability: associations store Orca ids **and** the normalized Git remote + path; resolution on
  any machine matches by `id → remote → path`. Unresolvable refs are preserved and shown as
  *unavailable*.

## Persistence (`src/store.ts`)

- Layout: `<dir>/notes/<id>.json`, `<dir>/deleted/<id>.json` (tombstones), `<dir>/meta.json`
  (schema version, order sequence), `<dir>/conflicts/` (preserved losers), `<dir>/corrupt/`
  (invalid files, never loaded). Backups go to a **machine-local** directory outside the collection
  (`$ORCA_USER_DATA_PATH/plugins-data/post-it/backups` or `~/.postit/backups`), capped at 200 files.
- Writes: temp file + `fsync` + rename (atomic), with temp-file cleanup on error. All writes are
  serialized through a promise queue.
- Before every write, `guardNote(id)` merges any unseen external change to that file, so a write
  never clobbers another machine's edit; true concurrent edits are last-writer-wins by
  `(updatedAt, origin)` with the loser preserved in `conflicts/` (and the previous file in backups).
- External changes: `fs.watch` on the folder + a 3 s stat-poll + `refreshIfChanged()` on read
  requests + a manual refresh action + reload on panel open. Missing or unreadable configured
  folder → status `missing-dir`/`error`, in-memory data kept, writes refused, never an empty
  overwrite. Tombstones newer than a note delete it locally (no resurrection across machines).
- `storageDir` setting selects the folder (absolute path, `~` expanded); switching copies the
  collection into an empty target (guarding against self/nested copies); clearing resets to the
  default folder.

## Agent handoff (`src/orca.ts` + worker `agent.dispatch`)

- Destination precedence: note's worktree → a worktree of its project → current worktree → explicit
  choice. Unavailable associated worktree → picker asks for a replacement.
- Modes:
  - existing terminal agent (`terminal.sendText` with `enter`, then `terminal.focus`),
  - existing Orca chat agent (`orca orchestration send --type status` to `orca_session_id`),
  - resume session (`agent.resume` + `terminal.sendText`),
  - new agent (`agent.launch`, or `orca agent launch` when custom model/effort is chosen),
  - new worktree (`workspace.create`, or `orca worktree create` when custom model/effort is chosen).
- Prompt defaults to title + blank line + body, verbatim, user-editable in the picker; never
  rewritten. The note is never mutated; in-flight sends are de-duplicated per note+target; failures
  return `{ok: false, error}`; success shows a toast + desktop notification.

## UI notes

- All note text is escaped (`esc`), links are `<a data-href>` opened via `shell.openExternal` from
  a real click. No markdown, no HTML interpretation of note content.
- Composer captures context when opened (not on save) and lets you clear or pick a different
  project/worktree inline; `Esc`/outside-click finalizes; empty drafts are discarded (with undo if
  already created).
- Theme: `--orca-*` frame variables + `html.dark` palette pairs; reduced-motion respected;
  focus-visible rings; aria-labels on icon buttons; drag disabled while searching.
