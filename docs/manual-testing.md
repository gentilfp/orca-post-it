# Manual acceptance checklist

Run on a machine with Orca ≥ 1.4.274 after `orca plugin dev load . --approve <fp>` (or an install)
and enabling the plugin in **Settings → Plugins**.

## Sidebar panel

- [ ] Open the **Post-it** tab in the right sidebar: header (brand, search, folder, refresh,
      layout toggle), view tabs (Notes/Archive/Trash), filters (All/Current project/No project),
      composer, and notes appear.
- [ ] Click **Take a note...** → composer expands, body focused; type multiline text; click
      outside → note saved and appears at the top of OTHERS. Open composer, type nothing, click
      away → no note created. Type, then `Esc` → composer closes, note kept.
- [ ] New note inherits the active worktree: with a worktree focused, the composer chip shows
      `project / branch`. Clearing the chip creates a global note; clicking `+` lets you pick
      another project/worktree. Switching worktrees while composing leaves the association intact.
- [ ] Click a note → edit dialog; edit text → autosaves (JSON file in the notes folder updates);
      whitespace/multiline preserved. Clicking **Change…** for project/worktree and canceling
      returns cleanly to the edit dialog.
- [ ] Palette icon on a card → popover; pick a color → card + file update immediately; current
      color marked.
- [ ] Pin icon → note moves to PINNED (top). Unpin → back to top of OTHERS.
- [ ] Drag a card onto another → order changes and persists after reopening the panel and
      restarting Orca. While searching, cards are not draggable.
- [ ] Search filters live (title/body/project/worktree names, case-insensitive). Filters: All /
      Current project / No project. With no workspace active, Current project is disabled.
- [ ] Archive a card → moves to Archive; Unarchive restores. Overflow menu → Delete → Undo toast
      restores; Trash tab → Restore or Delete forever (confirmation dialog). Archived/trashed notes
      keep color + association.
- [ ] Overflow menu → Duplicate note (new id, same content/color/association), Copy note content;
      menu popover closes after selecting an item.
- [ ] Layout toggle (header) switches cards ↔ compact list; persists across restarts.
- [ ] Light and dark themes: switch Orca's theme → panel follows immediately, colors readable.
- [ ] Narrow (300 px) and wide (600 px+) sidebar: no horizontal scroll, popovers stay in bounds,
      masonry adapts (1 column narrow, more columns wide).
- [ ] An `https://…` URL in a note is clickable and opens in the browser.

## Context & storage

- [ ] Remove a worktree that has notes → notes survive, chip shows *unavailable*; reassign or clear
      via overflow menu → **Edit project / worktree**.
- [ ] Switch Orca projects → board stays intact and reflects the active filter.
- [ ] Folder icon → storage dialog shows the current folder + status; set a new absolute path →
      notes copy into an empty target; **Use default** resets back to Orca's default notes folder.
      Edit a note file externally → panel refreshes automatically (or via the refresh button).
      Set a nonexistent path without "Create & use folder" → error shown, nothing overwritten.
- [ ] Restart Orca → notes, colors, order, pins, associations, archive/trash all persist.

## Agent handoff

- [ ] Send icon on a note → picker opens with the note's worktree preselected (or current worktree
      for a global note). Running terminal and Orca chat agents are listed with live state; pick
      one → Send → toast "Sent to …", agent receives the prompt verbatim, note unchanged.
- [ ] Pick **New agent** → installed agents appear dynamically; optional model + reasoning effort
      work when provided; agent launches in that worktree with the note as prompt.
- [ ] Pick **Resume** → past sessions for the worktree appear; resuming sends the prompt into the
      resumed session.
- [ ] Check **Create a new worktree** + optional name → new worktree created, agent started there
      with the prompt.
- [ ] Edit the prompt in the picker → edited text is sent; the note itself is unchanged.
- [ ] Send with no workspace available → clear error, retry allowed, no duplicates on double click.
- [ ] Command `Post-it: New note` (`Mod+Alt+N`) opens the panel with the composer focused.

## Automated

```sh
npm test        # 59 tests: note domain, store, worker, render escaping, jsdom UI
npm run typecheck && npm run validate && npm run check
```
