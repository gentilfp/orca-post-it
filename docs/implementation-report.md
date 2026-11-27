# Implementation report

Date: 2026-11-27. Orca 1.4.279 (host API 1.10) on macOS. Plugin loaded as `local.post-it` from
this folder via `orca plugin dev load . --approve <fingerprint>`.

## Implemented and verified in the real app

- **Registration & surfaces**: manifest validates (`orca plugin validate .` ok); `orca plugin
  check .` ok (editor statically checked, 10 files load). Sidebar panel (`ui: "html"`), custom
  editor on `.postit`, new-file kind, 3 commands, 2 keybindings, 4 events, 2 settings — all listed
  by validate and loaded.
- **Real Orca install**: dev-loaded, approved, enabled; worker starts (`orca plugin logs` shows
  `worker ready; notes folder /Users/gentilfp/.postit/notes (ok)`); `orca plugin dev request`
  exercised `notes.get`, `note.create/update/delete/destroy`, `context.get`, `agents.get`,
  `agent.suggest`, `board.open` against the live host.
- **Persistence on disk**: per-note JSON files observed at `~/.postit/notes/notes/<uuid>.json`;
  tombstones in `deleted/`; meta in `meta.json`.
- **Rendered UI**: screenshots captured with `orca plugin shot` (docs/screenshots/): panel at
  300/400/620 px, dark theme fully themed; board (custom editor) at 1100×700 in the main editor
  area via `board.open` (`opened: true`, focus unchanged). Masonry adapts columns; PINNED/OTHERS
  sections; association chips resolve (`orca-post-it / main`).
- **Agent handoff, end-to-end, not mocked** (temp repo `/tmp/postit-smoke`, since removed):
  - `agent.dispatch` mode `existing-agent` → `terminal.sendText` → the running **pi** agent in
    that worktree received the exact prompt and replied `ORCA_POST_IT_SMOKE_TEST` (verified in
    `orca terminal read`).
  - mode `new-worktree` → `workspace.create` created worktree `postit-smoke-wt` under
    `~/orca/workspaces/…` and launched pi there with the prompt (token present in terminal
    output). `workspaceId`/`terminalId` returned; summary "Started Pi in a new worktree".
  - mode `new-agent` → `agent.launch` started Codex/Pi (terminal created). Note: Orca's host log
    shows the *launch prompt* did not reach pi (`agent_launch_terminal_not_running_agent`) —
    launch-prompt delivery is host/agent-dependent; the sendText path is the verified one.
  - The dispatched note was byte-identical afterwards (state/color/association unchanged).
  - Dispatch to a stale terminal id fails safely with a clear error and no send.
- **Multi-view sync**: worker posts `notes.changed` and bumps `notes.rev` in shared storage;
  panel and editor both subscribe (verified by code path + jsdom test + live requests).

## Automated results (this machine)

- `orca plugin test .` → **56 tests, 56 pass, 0 fail** (5 files): note domain (validation,
  migration, search/filter/order/prompt/links/remotes), store on real temp dirs (persist/reload,
  atomic writes, external adoption, guard-before-write conflict preservation, tombstones,
  corrupt files, missing-dir, unreadable-dir), worker over `mockHost` (CRUD, suggest
  precedence incl. unavailable-worktree, dispatch modes asserting exact host calls, dedup,
  failure handling, storage.setDir), render escaping/XSS, and jsdom UI tests driving the real
  panel module (composer create/discard, pin/color/archive/delete-undo, send dialog dispatch,
  search, link opening, XSS).
- `tsc -p .` clean. `orca plugin validate .` ok. `orca plugin check .` ok.

## Implemented but not verified in the real GUI

- Clicking through the panel in a visible Orca window (the window was hidden for screenshots and
  `shot --act` only drives components panels, not html panels). The same DOM wiring is covered by
  the jsdom tests, and rendering is covered by screenshots.
- Light-theme screenshots: `orca plugin shot --theme light` flips the frame's `light` class (note
  colors switch correctly) but did not update the `--orca-*` variables in the capture on 1.4.279;
  real theme switches update both per the docs. Light palette uses the same tokens via
  `html.dark` selectors.
- Keybindings fire from the command palette (registered and validated; not pressed physically).

## Unsupported / limitations (honest list)

- No "Save selected text to Post-it" context-menu action: the plugin API has no supported
  context-menu/selection contribution point (checked manifest + host API + docs).
- No agent-type discovery API: the picker uses the typed agent union from host API 1.9 plus a
  validated custom id.
- No JSON export/import of the collection (the folder itself is the portable format).
- No backend/accounts/telemetry by design; multi-machine support is via a user-configured synced
  folder with per-note files, watch/poll refresh, conflict preservation, tombstones, and local
  backups — no CRDT, sequential use assumed.
- `orca plugin inspect` trips on `node_modules/.bin` symlinks — keep node_modules uncommitted
  (it is git-ignored) when inspecting locally.

## Commands executed (essentials)

```
orca plugin types . ; orca plugin validate . ; orca plugin check . ; orca plugin test .
npx tsc -p .   (typescript@5.9.3, devDependency)
orca plugin dev load . --approve <fingerprint>   (per content-hash change)
orca plugin dev request . <name> --data '<json>'  (live worker calls)
orca plugin open local.post-it --panel post-it
orca plugin shot local.post-it --out … --width … --theme dark|light
orca plugin shot local.post-it --editor /Users/gentilfp/.postit/notes/post-it.board.postit …
orca repo add --path … --kind folder ; orca repo hide --repo path:… ; orca project setup-delete …
orca terminal read/send/close … ; orca worktree list/rm …   (smoke test + cleanup)
```

## Cleanup performed

Smoke-test repo, worktree, terminals, and note removed; probe repo removed; `~/.postit` helper
folder project hidden; `~/.codex/config.toml` untouched (already contained the trust entry);
notes collection left empty for the reviewer.

## Recommended next steps for review

1. Read `src/store.ts` conflict/tombstone logic and `src/orca.ts` dispatch — the two
   reliability-critical areas.
2. Try the send picker against a real running agent; compare with Orca's native review handoff.
3. Decide whether to publish under the `orca-plugin` GitHub topic (add license + catalog entry)
   and whether to keep `~/.postit/notes` as the default folder or move it under Orca's profile
   dir when `ORCA_USER_DATA_PATH` is present.
4. Consider a "Save selection to Post-it" if Orca adds a supported context-menu contribution point.
