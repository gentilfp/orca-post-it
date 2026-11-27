# Technical discovery — Orca plugin platform (as of Orca 1.4.279, host API 1.10)

Sources: installed Orca app (`/Applications/Orca.app`), `orca` CLI 1.4.279, `orca plugin types`
generated typings, official docs fetched from https://github.com/stablyai/orca
(`docs/reference/plugin-authoring.md`, `plugin-manifest.md`, `plugin-host-api.md`,
`plugin-declarative-ui.md`, `plugin-theme-tokens.md`), and community plugins
(TonyKey/orca-dashboard-os, Roflochinsky/beads-orca, faisalmuhammad/orca-sidequest — cloned to
/tmp/ref for reference only, not vendored; their licenses were respected, no code copied).

## Plugin model

- A plugin is a folder with `orca-plugin.json` (manifest v2). `execution` profiles:
  `data` < `declarative` < `sandboxed-ui` < `trusted-worker`.
- We use **`trusted-worker`**: `main` (`src/worker.ts`) runs in a separate Node process **as the
  user** on the Orca host. `node:` builtins resolve normally ("A worker runs as you and can read
  your files…"), which is what makes the filesystem-backed notes folder possible. Capabilities
  still gate every `orca.host.call`.
- No build step: Orca transpiles `.ts`/`.tsx` entries when loading them. Only `orca`, `orca/*`
  and relative imports are allowed in frames; workers may also use `node:*`.
- Validation/install: `orca plugin validate .`, `orca plugin check .`, `orca plugin test .`,
  `orca plugin dev load . [--approve <fingerprint>]`, `orca plugin dev watch .`,
  `orca plugin shot`, `orca plugin open`, `orca plugin dev request . <name> --data '<json>'`.
  Development folders reload on file change; the approval fingerprint covers file contents, so
  after edits a `dev load` prints a new fingerprint to approve (observed behavior on 1.4.279).

## Surfaces we use

- **Sidebar panel**: `contributes.panels[]` with `"ui": "html"` and a `.ts` entry — a full HTML
  frame (isolated process, `window.orca`), so custom CSS/colors/masonry/drag-drop are possible.
  Components (TSX) panels were considered but cannot express colored cards, popovers, or
  drag-and-drop (props are semantic only: tones/surfaces, no arbitrary colors).
- **Expanded board in the main editor area**: `contributes.customEditors[]` on extension
  `.postit` + `contributes.newFiles[]` for untitled boards. A custom editor opens *files* in an
  editor tab. The worker opens `<notesDir>/post-it.board.postit` via `editor.open` on a workspace
  containing it; if none exists it registers the folder with `orca repo add --kind folder`
  (via CLI from the worker, which reaches the running app through `ORCA_USER_DATA_PATH`),
  hides the helper project (`project.setHidden`), and calls `editor.open`. Fallback:
  `orca plugin open <key> --editor <file>` (CLI), which auto-creates a folder workspace.
  The editor frame ignores the document content (the board renders from the worker).
- **Commands/keybindings**: `contributes.commands` (worker-registered via
  `orca.commands.register`) + `contributes.keybindings` (`Mod+Alt+N`, `Mod+Alt+B` — validated,
  no conflicts). Opening the panel from a command uses `orca plugin open <key> --panel post-it`
  (CLI fallback: `commands.run sidebar.right.toggle`).
- **Settings**: `contributes.settings` (`storageDir`, `layout`) shown in Orca Settings, read via
  `settings.get` (`settings:own`).

## Host API used (all verified live on this machine)

| Method | Capability | Used for |
| --- | --- | --- |
| `workspace.readContext` | workspace:read | focused workspace id/branch/terminals |
| `workspace.list` | workspace:read | all workspaces incl. `kind:"folder"`, `projectId`, `path`, `hostId` |
| `project.list` | workspace:read | projects; git remote read separately via `git remote get-url origin` for portable identity |
| `agents.list` | agent:read | running agents per workspace (terminalId, agent, state, sessionId, task) |
| `agent.listSessions` | history:read | resumable past sessions |
| `terminal.sendText` | terminal:send | **dispatch to an existing agent** (verified end-to-end) |
| `agent.launch` | agent:launch | new agent with initial `prompt` |
| `agent.resume` | agent:launch | resume session by id, then sendText |
| `workspace.create` | workspace:create | new worktree + agent + prompt (verified end-to-end) |
| `workspace.open` / `editor.open` | workspace:write | board tab (editor.open alone, to avoid stealing focus) |
| `terminal.focus` | workspace:write | focus the agent terminal after sending |
| `project.setHidden` | workspace:write | hide the helper folder project |
| `commands.run` | workspace:write | sidebar toggle fallback |
| `notifications.show` | notifications:show | "Sent to …" confirmation |
| `storage.*` / `settings.*` | storage:own / settings:own | machine-local prefs, rev counter, machineId |

Events (`contributes.events` + `orca.events.on`): `workspace.created`, `workspace.removed`,
`workspace.changed`, `agent.status.changed`. Panels additionally subscribe via `on(...)` /
`events.subscribe`; theme via `on('theme')` + `--orca-*` CSS vars + `light`/`dark` class on
`<html>` (frame CSS variables documented in plugin-theme-tokens.md).

## Key findings / constraints

- **No host method lists agent types.** The typed `agent` union in `agent.resume`
  (host API 1.9) is the de-facto list; we embed it as the picker's known types plus a validated
  custom id passed to `agent.launch`.
- **`terminal.sendText` works for agent dispatch**; `orca terminal send` CLI is refused while an
  agent shows a trust/permission prompt (`agent_prompt_blocked`). `agent.launch`'s `prompt` is
  sent "once the agent is ready" — in testing, pi did not receive the launch prompt (host log:
  `agent_launch_terminal_not_running_agent`), while sendText to the running agent delivered it
  verbatim. Codex needed a one-time hook-trust review in its terminal.
- **No filesystem capability exists** — but trusted workers have real `node:fs` as the user, so
  the configurable notes directory is implemented worker-side with `fs.watch` + polling +
  refresh-on-request. There is no directory-picker API in frames; the storage folder is set as
  an absolute path in Settings / the panel's storage dialog (`~` expanded).
- **Panel↔worker↔editor sync**: `plugin.request`/`panels.handle` (inputs ≤64 KiB, answers
  ≤1 MiB, must be strict JSON — `undefined` fields are rejected, so answers are sanitized) and
  `panels.post` events (≤256 KiB, 200/10 s). Additionally a `notes.rev` key in the shared
  `storage:own` store wakes every frame via `storage.onDidChange`, so both views stay in sync
  even if a post is missed.
- **`orca plugin shot --theme`** paints the app for the capture but the frame's `--orca-*`
  variables did not update in the capture on 1.4.279 (only the `light`/`dark` class flipped);
  real theme changes update both in place (documented). Dark shots are fully representative.
- Custom editor files: documents capped 64 MiB; editors that never edit never dirty the tab.
- Plugin folder limits: ≤2000 files / 50 MiB; `.orca/`, `.git/`, `node_modules/` skipped in dev
  but **symlinks are refused** (node_modules/.bin contains symlinks — keep it git-ignored and be
  aware `orca plugin inspect` trips on it).
- Manifest v2 requires `engines.orca >= 1.4.245`; we set `>=1.4.274` (custom SVG path icon).
  Reserved: publisher `stablyai`/`official`/… and ids starting `orca-` are catalog-only; our id
  `post-it` with publisher derived from the repo owner is fine.
