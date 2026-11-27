# Post-it

**Colorful, local-first sticky notes for Orca. Capture now. Delegate later.**

Post-it is Google Keep inside Orca: a right-sidebar panel for frictionless capture, an expanded
board in the main editor area, and one superpower — any note can be sent straight to an existing
or newly launched coding agent in the right worktree.

A sticky note stays a sticky note: sending it to an agent never changes its content, color,
project, pin, or position.

![Post-it sidebar panel, dark theme](docs/screenshots/panel-dark.png)
![Post-it expanded board, dark theme](docs/screenshots/board-dark.png)

## Features

- **Sidebar panel** — create, edit, recolor, pin, archive, delete, search, filter, and send notes
  without leaving your current agent, editor, or terminal.
- **Expanded board** — a full-sized masonry board in Orca's main editor area (open a
  `post-it.board.postit` file, use *New Post-it board* from the tab-bar + menu, or run
  **Post-it: Open notes board** / `Mod+Alt+B`). Both views share one state and stay in sync live.
- **Local-first storage** — one versioned JSON file per note in a folder on your machine. No
  backend, no account, no telemetry, no network needed. Point the folder at a directory managed
  by iCloud Drive / Google Drive / Dropbox / Syncthing to use the same notes on several machines
  (see [Multi-machine notes](#multi-machine-notes)).
- **Project & worktree awareness** — new notes automatically inherit the active worktree (or its
  project); you can change or clear the association any time. Removing a worktree or project
  never deletes its notes; the chip is marked *unavailable* until reassigned.
- **Agent handoff** — every note has a **Send to agent** action with a destination picker:
  the note's worktree, a worktree of its project, or the current one. Pick a running agent (with
  live status), resume a previous session, start a new agent with the note as its initial
  prompt, or create a new worktree + agent. The outgoing prompt defaults to the note's title and
  body verbatim and can be edited before sending.
- **Colors, pins, drag-to-reorder, archive, trash with undo, permanent delete with
  confirmation, duplicate, copy as text, compact list layout** (`Settings → Post-it → Board
  layout`).
- **Commands & shortcuts** — `Post-it: Open Post-it`, `Post-it: New note` (`Mod+Alt+N`),
  `Post-it: Open notes board` (`Mod+Alt+B`).
- **Links** — `http(s)://` URLs in notes are clickable and open in your browser via Orca's
  `shell.openExternal`.
- **Light & dark** — follows Orca's theme live, with tuned note palettes for both modes.

## Install

Requirements: Orca desktop app ≥ 1.4.274.

From a terminal:

```sh
orca plugin install gentilfp/orca-post-it     # once published to a catalog/Git repo
```

or install the local folder (development):

```sh
git clone <this repo> && cd orca-post-it
orca plugin dev load .          # prints a fingerprint
orca plugin dev load . --approve <fingerprint>
```

Then enable it in **Settings → Plugins** (approving the listed capabilities) and open the
**Post-it** tab in Orca's right sidebar.

## Develop

```sh
npm install            # dev-only: typescript, @types/node, jsdom (runtime needs nothing)
npm run validate       # orca plugin validate .
npm run check          # orca plugin check . (validates + statically checks the editor)
npm test               # orca plugin test . — 73 tests: domain, storage, worker, UI (jsdom)
npm run typecheck      # tsc -p .
npm run dev            # orca plugin dev watch . — loads into Orca, hot-reloads on save
```

No build step: Orca transpiles the TypeScript/TSX sources when it loads them.
`orca plugin types .` regenerates the API typings into `.orca/types/` (git-ignored).

Screenshots while developing: `orca plugin shot . --out /tmp/panel.png --width 400 --theme dark`.

## Using it

- Click **Take a note...**, type, click away — saved automatically. `Esc` closes the composer
  without losing content; empty drafts are discarded.
- Click a note to edit it (autosaves). The palette icon on a card changes its color directly.
- Pin notes to keep them on top; drag cards to reorder (disabled while searching).
- **Archive** and **Trash** are tabs under the header; deletion shows an **Undo** toast; Trash can
  restore or delete forever (asks first).
- Filters: **All notes / Current project / No project**, plus search over titles, bodies, and
  project/worktree names.
- **Send to agent** (paper-plane icon): choose destination and agent, optionally edit the
  outgoing prompt, hit **Send**. You get a toast + desktop notification; failures are reported
  and the note is never modified.
- Expand the board with the ⤢ icon in the header.

## Multi-machine notes

By default notes live in `~/.postit/notes/` (one `<uuid>.json` per note, plus `deleted/`
tombstones and `meta.json`). To share the same collection between computers:

1. On each machine, set **Settings → Post-it → Notes folder** (or the folder icon in the panel
   header) to the *same* synchronized folder, e.g. an iCloud Drive / Google Drive / Dropbox /
   Syncthing directory — each machine uses its own absolute path to it.
2. Post-it detects external changes (file watching + polling + refresh on open/focus + the
   refresh button) and merges them. Conflicting concurrent edits are preserved in `conflicts/`
   and older versions in a machine-local `~/.postit/backups/`; permanent deletes leave
   tombstones in `deleted/` so another machine cannot resurrect them.
3. Project associations are portable: notes store the Orca project/workspace ids **plus** the
   normalized Git remote (e.g. `github.com/owner/repo`) and path, and are resolved against the
   local machine by id → remote → path. Unresolvable associations are kept and marked
   unavailable, never silently redirected.

This is filesystem portability only — Post-it never talks to the sync provider, and there is no
real-time collaboration (last writer wins per note, conflicts preserved).

## How agent handoff works

Dispatch goes through Orca's supported host APIs only:

- **existing agent** → `terminal.sendText` into the agent's terminal (the prompt is delivered
  exactly as written; if the agent is busy it queues), then the terminal is focused;
- **resume session** → `agent.resume` + `terminal.sendText` into the resumed terminal;
- **new agent** → `agent.launch` with the note as the initial prompt;
- **new worktree + agent** → `workspace.create` with `agent` + `prompt`.

The destination defaults to the note's worktree, else a worktree of its project, else the
current worktree; if the note's worktree is gone, you are asked to pick a replacement instead of
silently dispatching elsewhere. Sending never modifies the note. Double-sends are de-duplicated.

## Privacy & safety

- Note content is treated as untrusted text: it is always HTML-escaped, never executed, and only
  sent anywhere when you explicitly press **Send**.
- No shell commands are built from note text; dispatch uses Orca's typed host methods.
- Capabilities requested are limited to what the features need (see `orca-plugin.json`):
  workspace/agent read + launch, terminal send, workspace create/write, notifications, history
  read, and the plugin's own storage/settings.

## Project layout

```
orca-plugin.json      manifest v2 (trusted-worker): panel, custom editor, commands, keys, settings
src/
  types.ts            versioned note model + DTOs
  note.ts             pure domain logic (validation, search, ordering, prompts, links)
  store.ts            per-note JSON store: atomic writes, watch/poll, conflicts, tombstones, backups
  orca.ts             all host-API calls (context, projects, agents, dispatch, board opening)
  protocol.ts         typed panel↔worker contract
  worker.ts           the worker: handlers, events, commands, watching
  *.test.ts           domain / storage / worker tests (orca plugin test)
ui/
  panel.ts            sidebar panel entry (html frame)
  editor.ts           expanded board entry (custom editor frame)
  app.ts              shared UI controller (one app, two homes)
  render.ts           pure HTML renderers (escaping, linkify) + render.test.ts
  app.test.ts         jsdom integration tests driving the real panel
  styles.ts, icons.ts
docs/                 discovery notes, architecture, manual test checklist, implementation report
```

## Known limitations

- **Capture selected text** from editors/terminals/agents is not offered: Orca's plugin API has
  no supported context-menu or selection-access contribution point (as of Orca 1.4.279).
- `agent.launch` prompt delivery depends on Orca's per-agent readiness detection; some agents
  (e.g. pi) did not receive the launch prompt in testing, while `terminal.sendText` to a running
  agent worked for all tested agents. The send dialog therefore lists running agents first.
- JSON export/import of the whole collection is not included (the folder itself is portable).
- The expanded board needs a `.postit` file; Post-it opens `post-it.board.postit` in your notes
  folder (registering that folder as a hidden Orca folder-project if needed).
- `orca plugin shot --theme light` flips the frame's `light` class but not the `--orca-*`
  variables in the capture; real theme switches update both (see docs/implementation-report.md).

## License

No license file is included yet; the repository owner should add one before publishing.
