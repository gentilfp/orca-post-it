# Manual acceptance checklist

Do this on a machine with Orca ≥ 1.4.274, after `orca plugin dev load . --approve <fp>` (or an
install) and enabling the plugin in Settings → Plugins.

## Panel & board

- [ ] Open the **Post-it** tab in the right sidebar: header (brand, search, folder, refresh,
      expand, layout), view tabs (Notes/Archive/Trash), filters (All/Current project/No project),
      composer, notes appear.
- [ ] Click **Take a note...** → composer expands, body focused; type multiline text; click
      outside → note saved and appears at the top of OTHERS. Open composer, type nothing, click
      away → no note created. Type, then `Esc` → composer closes, note kept.
- [ ] New note inherits the active worktree: with a worktree focused, the new note's chip shows
      `project / branch`. Switch worktree while composing → association unchanged.
- [ ] Click a note → editor dialog; edit text → autosaves (check the JSON file in the notes
      folder changes); whitespace/multiline preserved.
- [ ] Palette icon on a card → popover; pick a color → card + file change immediately; current
      color marked.
- [ ] Pin icon → note moves to PINNED (top). Unpin → back to top of OTHERS.
- [ ] Drag a card onto another → order changes and persists after closing/reopening the panel
      and after restarting Orca. While searching, cards are not draggable.
- [ ] Search filters live (title/body/project names, case-insensitive). Filters: All / Current
      project (project-level + its worktrees) / No project. With no workspace active, Current
      project is disabled.
- [ ] Archive a card → disappears from Notes, appears in Archive; Unarchive restores. Overflow
      menu → Delete → Undo toast restores; Trash tab → Restore or Delete forever (confirm
      dialog). Archived/trashed notes keep color + association.
- [ ] Overflow menu → Duplicate note (new id, same content/color/association), Copy note content.
- [ ] Expand icon → board opens in the main editor area (a `.postit` tab); create/edit there →
      sidebar updates live, and vice versa. Also try the tab-bar + menu → **New Post-it board**.
- [ ] Layout toggle (header) switches cards ↔ compact list; persists across restarts.
- [ ] Light and dark themes: switch Orca's theme → panel follows immediately, colors readable.
- [ ] Narrow (300 px) and wide (600 px+) sidebar: no horizontal scroll, popovers in bounds,
      masonry adapts (1 column narrow, more columns wide).
- [ ] A `https://…` URL in a note is a link; clicking opens the browser (Orca may ask once per
      host).

## Context & storage

- [ ] Delete/remove a worktree that has notes → notes survive, chip shows unavailable; reassign
      or clear via overflow menu → Edit project / worktree.
- [ ] Switch Orca projects → board unchanged, still shows all notes.
- [ ] Folder icon → storage dialog shows the current folder + status; set a new absolute path
      (e.g. a Syncthing/iCloud folder) → notes move/copy there; edit a note file externally
      (or in another Orca on another machine) → the panel refreshes within a few seconds; the
      refresh button forces it. Set a nonexistent path without "create" → error shown, nothing
      overwritten.
- [ ] Restart Orca → notes, colors, order, pins, associations, archive/trash all persist.

## Agent handoff

- [ ] Send icon on a note → picker opens with the note's worktree preselected (or current
      worktree for a global note). Existing agents listed with live state; pick one → Send →
      toast "Sent to …", the agent's terminal receives the exact title+body text (check the
      terminal), terminal focused. Note unchanged.
- [ ] Pick "start a new agent" + agent type → a new terminal launches in that worktree with the
      note as prompt (delivery of the launch prompt depends on the agent; check the terminal).
- [ ] "Create a new worktree" + name → new worktree created, agent started there with the prompt.
- [ ] Edit the prompt in the picker → the edited text is sent; the note is unchanged.
- [ ] Send with no workspace available → clear error, retry allowed, no duplicates on double
      click.
- [ ] Commands: `Post-it: New note` (`Mod+Alt+N`) opens the panel with the composer focused;
      `Post-it: Open notes board` (`Mod+Alt+B`) opens the board.

## Automated

```sh
npm test        # 73 tests: note domain, store (fs, conflicts, tombstones), worker (mock host,
                # incl. dispatch calls), render escaping, jsdom UI driving
npm run typecheck && npm run validate && npm run check
```
