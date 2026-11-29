<div align="center">
  <img src="assets/icon.png" width="64" height="64" alt="Post-it icon" />
  <h1>Post-it</h1>
  <p><strong>Colorful, local-first sticky notes for Orca. Capture now. Delegate later.</strong></p>
  <p>
    <img src="docs/screenshots/panel-dark.png" width="440" alt="Post-it sidebar panel in Orca" />
  </p>
</div>

Post-it brings Google Keep–style sticky notes into Orca's right sidebar, with one superpower: any
note can be sent straight to an existing or newly launched coding agent in the right worktree.

A sticky note stays a sticky note — sending it to an agent never changes its content, color,
project, pin, or position.

## Features

- **Right-sidebar panel** — create, edit, recolor, pin, archive, delete, search, filter, and send
  notes without leaving your current agent, editor, or terminal.
- **Local-first storage** — one versioned JSON file per note in a folder on your machine. No
  backend, no account, no telemetry, no network needed. Point the folder at a directory managed by
  iCloud Drive, Google Drive, Dropbox, or Syncthing to share notes across machines (see
  [Multi-machine notes](#multi-machine-notes)).
- **Project & worktree awareness** — new notes automatically inherit the active worktree (or its
  project), and you can pick, change, or clear the association right from the composer or note
  menu. Removing a worktree or project never deletes its notes; the chip is marked *unavailable*
  until reassigned.
- **Agent handoff** — every note has a **Send to agent** action with a destination picker
  (the note's worktree, a worktree of its project, or the current worktree):
  - send to a running **terminal** or **Orca chat** agent (with live status),
  - **resume** a previous agent session,
  - **launch a new agent** (dynamically populated from your installed agents, with optional model
    and reasoning effort), or
  - **create a new worktree + agent** in one step.
  The outgoing prompt defaults to the note's title and body verbatim and can be edited before
  sending.
- **Colors, pins, drag-to-reorder, archive, trash with undo, permanent delete with confirmation,
  duplicate, copy as text, and card/list layouts** (`Settings → Post-it → Board layout` or the
  header toggle).
- **Commands & shortcuts** — `Post-it: Open Post-it` and `Post-it: New note` (`Mod+Alt+N`).
- **Clickable links** — `http(s)://` URLs in notes open in your browser via Orca's
  `shell.openExternal`.
- **Light & dark** — follows Orca's theme live, with tuned note palettes for both modes.

## Install

Requires Orca desktop app **≥ 1.4.274**.

```sh
orca plugin install gentilfp/orca-post-it
```

Or load from a local clone (development):

```sh
git clone https://github.com/gentilfp/orca-post-it.git
cd orca-post-it
orca plugin dev load .          # prints a fingerprint
orca plugin dev load . --approve <fingerprint>
```

Enable the plugin in **Settings → Plugins** (approving the listed capabilities) and open the
**Post-it** tab in Orca's right sidebar.

## Usage

- Click **Take a note...** (or press `Mod+Alt+N`), type, and click away or press `Esc` — notes
  save automatically and empty drafts are discarded.
- Use the association chip in the composer footer to keep, change, or clear the project/worktree
  link before saving.
- Click a note to edit it (autosaves). Hover a card for quick actions: **Color**, **Archive**,
  **Send to agent**, **More**, and **Pin**.
- Pin notes to keep them at the top; drag cards to reorder (disabled while searching).
- Switch between **Notes**, **Archive**, and **Trash** tabs under the header. Deletion shows an
  **Undo** toast; Trash lets you restore or permanently delete (with confirmation).
- Filter by **All notes**, **Current project**, or **No project**, and search across titles,
  bodies, and project/worktree names.
- Click the **paper-plane** icon to send a note to an agent. You get a toast and desktop
  notification on success; failures are reported clearly and the note is never modified.

## Multi-machine notes

By default, notes live in Orca's plugin data folder (or `~/.postit/notes/` when
`ORCA_USER_DATA_PATH` is not set), stored as one `<uuid>.json` file per note plus `deleted/`
tombstones and `meta.json`. To share the same collection between machines:

1. On each machine, open **Settings → Post-it → Notes folder** (or click the folder icon in the
   panel header) and point it at the *same* synchronized directory (iCloud Drive, Google Drive,
   Dropbox, Syncthing, etc.) using each machine's local absolute path.
2. Post-it detects external changes via file watching, periodic polling, refresh on open, and the
   manual refresh button. Concurrent conflicting edits are preserved in `conflicts/`, previous
   versions are backed up locally outside the synced folder, and permanent deletes write
   tombstones in `deleted/` so another machine cannot resurrect them.
3. Project associations are portable: notes record the Orca ids **plus** the normalized Git remote
   (e.g. `github.com/owner/repo`) and path, resolving on each machine by `id → remote → path`.
   Unresolvable associations are kept and marked *unavailable*, never silently redirected.

This is filesystem portability only — Post-it never talks to sync providers directly, and assumes
sequential rather than real-time collaborative editing.

## How agent handoff works

- **Existing terminal agent** → `terminal.sendText` delivers the prompt verbatim (queued if busy),
  then focuses the terminal.
- **Existing Orca chat agent** → delivers the prompt directly to the chat session via Orca's CLI.
- **Resume session** → `agent.resume` followed by `terminal.sendText` into the resumed terminal.
- **New agent** → `agent.launch` (or Orca CLI when a custom model/effort is specified) with the
  note as the initial prompt.
- **New worktree + agent** → `workspace.create` (or Orca CLI with model/effort) with `agent` +
  `prompt`.

Destination precedence defaults to: note's worktree → a worktree of its project → current worktree.
If a note's worktree is gone, you are asked to pick a replacement instead of silently dispatching
elsewhere. Double-sends are de-duplicated.

## Privacy & safety

- Note content is treated as untrusted text: it is always HTML-escaped, never executed, and only
  sent to an agent when you explicitly press **Send**.
- No shell commands are built from note text; dispatch uses Orca's typed host APIs and argument
  arrays (`execFile`).
- Capabilities are limited to what the features need (see [orca-plugin.json](orca-plugin.json)):
  workspace/agent read & launch, terminal send, workspace create/write, notifications, history
  read, and the plugin's own storage/settings.

## Development

```sh
npm install            # dev-only: typescript, @types/node, jsdom (runtime has zero dependencies)
npm run validate       # orca plugin validate .
npm run check          # orca plugin check .
npm test               # orca plugin test . — 59 tests: domain, store, worker, render, jsdom UI
npm run typecheck      # tsc -p .
npm run dev            # orca plugin dev watch . — loads into Orca, hot-reloads on save
```

No build step is needed: Orca transpiles TypeScript sources on load. Run `npm run types`
(`orca plugin types .`) to regenerate Orca API typings into `.orca/types/` (git-ignored).

Capture a fresh panel screenshot while developing:

```sh
orca plugin shot . --out docs/screenshots/panel-dark.png --width 480 --theme dark
```

## Project layout

```text
orca-plugin.json      manifest v2 (trusted-worker): sidebar panel, commands, keybinding, settings
assets/icon.png       plugin icon
src/
  types.ts            versioned note model + DTOs
  palette.ts          semantic note color palette
  note.ts             pure domain logic (validation, search, ordering, prompts, links)
  store.ts            per-note JSON store: atomic writes, watch/poll, conflicts, tombstones, backups
  orca.ts             host-API & CLI integration (context, projects, agents, dispatch)
  protocol.ts         typed panel ↔ worker contract
  worker.ts           worker entry: request handlers, events, commands, file watching
  *.test.ts           domain, storage, and worker tests
ui/
  panel.ts            sidebar panel entry (html frame)
  frame.ts            typed window.orca accessor
  app.ts              panel UI controller
  render.ts           pure HTML renderers (escaping, linkify) + render.test.ts
  app.test.ts         jsdom integration tests driving the real panel
  styles.ts, icons.ts
docs/                 architecture overview and manual testing checklist
```

## Known limitations

- **Capture selected text** from editors/terminals/agents is not offered because Orca's plugin API
  does not expose a context-menu or selection-access contribution point yet.
- Launch-prompt delivery for **New agent** depends on Orca's per-agent readiness detection; sending
  to an already-running agent works across all tested agents, so running agents are listed first.
- Whole-collection JSON export/import is not included (the notes folder itself is plain JSON files).

## License

[MIT](LICENSE)
