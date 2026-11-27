// Pure renderers: state -> HTML strings. All note content goes through esc(); URLs become
// <a data-href> handled by a delegated click that calls orca.shell.openExternal. No note text
// is ever interpreted as HTML or script.

import { findLinks, matchesSearch, applyFilter, sortNotes, type BoardFilter } from '../src/note'
import { PALETTE } from '../src/palette'
import type { ContextInfo, Note, NoteAssociation, NoteColorId, StorageState } from '../src/types'
import { icon } from './icons'

export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Renders plain text with clickable http(s) links; everything else escaped. */
export function linkify(text: string): string {
  const links = findLinks(text)
  if (links.length === 0) return esc(text)
  let out = ''
  let pos = 0
  for (const link of links) {
    out += esc(text.slice(pos, link.start))
    out += `<a data-href="${esc(link.url)}" href="${esc(link.url)}" rel="noopener noreferrer">${esc(link.url)}</a>`
    pos = link.end
  }
  out += esc(text.slice(pos))
  return out
}

export interface RenderCtx {
  view: 'panel'
  viewMode: 'notes' | 'archive' | 'trash'
  filter: BoardFilter
  query: string
  layout: 'cards' | 'list'
  context: ContextInfo | null
  storage: StorageState | null
  searching: boolean
  currentProject: { id: string; remote?: string | null; path?: string } | null
  counts?: { notes: number; archive: number; trash: number }
}

export function chipHtml(assoc: NoteAssociation | null | undefined, resolved?: { projectAvailable: boolean; workspaceAvailable: boolean }): string {
  if (!assoc?.project && !assoc?.workspace) return ''
  const parts: string[] = []
  if (assoc?.project) {
    const unavailable = resolved && !resolved.projectAvailable
    parts.push(
      `<span class="pi-chip${unavailable ? ' unavailable' : ''}" title="${esc(unavailable ? `${assoc.project.name} (unavailable)` : assoc.project.name)}">${icon('folder', 11)}<span class="pi-chip-label">${esc(assoc.project.name)}</span>${unavailable ? icon('warning', 11) : ''}</span>`
    )
  }
  if (assoc?.workspace) {
    const label = assoc.workspace.name
    const unavailable = resolved && !resolved.workspaceAvailable
    parts.push(
      `<span class="pi-chip${unavailable ? ' unavailable' : ''}" title="${esc(assoc.workspace.branch ?? assoc.workspace.name)}${unavailable ? ' (unavailable)' : ''}">${icon('branch', 11)}<span class="pi-chip-label">${esc(label)}</span>${unavailable ? icon('warning', 11) : ''}</span>`
    )
  }
  return `<div class="note-chip-row">${parts.join('')}</div>`
}

export function noteCardHtml(note: Note, ctx: RenderCtx, resolved?: { projectAvailable: boolean; workspaceAvailable: boolean }): string {
  const actions =
    ctx.viewMode === 'trash'
      ? `<button class="pi-iconbtn" data-act="restore" data-id="${esc(note.id)}" title="Restore" aria-label="Restore note">${icon('restore', 14)}</button>` +
        `<button class="pi-iconbtn danger" data-act="destroy" data-id="${esc(note.id)}" title="Delete forever" aria-label="Delete note forever">${icon('trash', 14)}</button>`
      : ctx.viewMode === 'archive'
        ? `<button class="pi-iconbtn" data-act="color" data-id="${esc(note.id)}" title="Color" aria-label="Change color">${icon('palette', 14)}</button>` +
          `<button class="pi-iconbtn" data-act="send" data-id="${esc(note.id)}" title="Send to agent" aria-label="Send note to agent">${icon('send', 14)}</button>` +
          `<button class="pi-iconbtn" data-act="unarchive" data-id="${esc(note.id)}" title="Unarchive" aria-label="Unarchive note">${icon('archive', 14)}</button>` +
          `<button class="pi-iconbtn" data-act="more" data-id="${esc(note.id)}" title="More" aria-label="More actions">${icon('more', 14)}</button>`
        : `<button class="pi-iconbtn" data-act="color" data-id="${esc(note.id)}" title="Color" aria-label="Change color">${icon('palette', 14)}</button>` +
          `<button class="pi-iconbtn" data-act="archive" data-id="${esc(note.id)}" title="Archive" aria-label="Archive note">${icon('archive', 14)}</button>` +
          `<button class="pi-iconbtn" data-act="send" data-id="${esc(note.id)}" title="Send to agent" aria-label="Send note to agent">${icon('send', 14)}</button>` +
          `<button class="pi-iconbtn" data-act="more" data-id="${esc(note.id)}" title="More" aria-label="More actions">${icon('more', 14)}</button>`
  const pin = `<button class="pi-iconbtn note-pin${note.pinned ? ' pinned' : ''}" data-act="pin" data-id="${esc(note.id)}" title="${note.pinned ? 'Unpin' : 'Pin'}" aria-label="${note.pinned ? 'Unpin note' : 'Pin note'}" aria-pressed="${note.pinned}">${icon('pin', 13)}</button>`
  const pinInBar = `<button class="pi-iconbtn${note.pinned ? ' pinned' : ''}" data-act="pin" data-id="${esc(note.id)}" title="${note.pinned ? 'Unpin' : 'Pin'}" aria-label="${note.pinned ? 'Unpin note' : 'Pin note'}" aria-pressed="${note.pinned}">${icon('pin', 13)}</button>`
  const draggable = ctx.searching ? '' : ' draggable="true"'
  const chips = chipHtml(note.association, resolved)

  if (ctx.layout === 'list') {
    const hasTitle = Boolean(note.title)
    const showSub = (hasTitle && Boolean(note.body)) || Boolean(chips)
    return `<article class="note" data-color="${esc(note.color)}" data-id="${esc(note.id)}" data-note tabindex="0"${draggable}>
      <div class="note-list-top">
        ${pin}
        ${hasTitle ? `<div class="note-title">${esc(note.title)}</div>` : `<div class="note-body" style="opacity:0.95;font-weight:500">${linkify(note.body)}</div>`}
        <div class="note-actions">${actions}</div>
      </div>
      ${showSub ? `<div class="note-list-sub">
        ${hasTitle && note.body ? `<div class="note-body">${linkify(note.body)}</div>` : ''}
        ${chips}
      </div>` : ''}
    </article>`
  }

  return `<article class="note" data-color="${esc(note.color)}" data-id="${esc(note.id)}" data-note tabindex="0"${draggable}>
    ${note.pinned ? `<span class="note-pin pinned" aria-hidden="true">${icon('pin', 13)}</span>` : ''}
    ${note.title ? `<h3 class="note-title">${esc(note.title)}</h3>` : ''}
    ${note.body ? `<div class="note-body${note.title ? '' : ' no-title'}">${linkify(note.body)}</div>` : ''}
    ${chips}
    <div class="note-actions">${actions}<span class="note-actions-sep" aria-hidden="true"></span>${pinInBar}</div>
  </article>`
}

export function swatchesHtml(current: string, noteId?: string): string {
  return `<div class="pi-swatches" role="radiogroup" aria-label="Note color">` +
    PALETTE.map((entry) => {
      return `<button class="pi-swatch${entry.id === 'default' ? ' default' : ''}" role="radio" aria-checked="${entry.id === current}" data-act="color-set"${noteId ? ` data-id="${esc(noteId)}"` : ''} data-color="${entry.id}" title="${esc(entry.label)}" aria-label="${esc(entry.label)}">${icon('check', 13)}</button>`
    }).join('') +
    `</div>`
}

export function headerHtml(ctx: RenderCtx): string {
  const warn = ctx.storage && ctx.storage.status !== 'ok'
  return `<header class="pi-header">
    <span class="pi-brand"><span class="pi-brand-mark">${icon('note', 13)}</span><span>Post-it</span></span>
    <label class="pi-search">${icon('search', 14)}<input type="search" data-act="search" placeholder="Search notes" aria-label="Search notes" value="${esc(ctx.query)}">${ctx.query ? `<button type="button" class="pi-search-clear" data-act="search-clear" title="Clear search" aria-label="Clear search">${icon('close', 12)}</button>` : ''}</label>
    <div class="pi-header-actions">
      <button class="pi-iconbtn${warn ? ' pi-storage-warn' : ''}" data-act="storage" title="${warn ? `Notes folder problem: ${esc(ctx.storage?.error ?? '')}` : 'Notes folder'}" aria-label="Notes folder and storage settings">${icon(warn ? 'warning' : 'folder', 15)}</button>
      <button class="pi-iconbtn" data-act="refresh" title="Refresh from disk" aria-label="Refresh notes from disk">${icon('refresh', 15)}</button>
      <span class="pi-header-sep" aria-hidden="true"></span>
      <button class="pi-iconbtn" data-act="layout" title="${ctx.layout === 'cards' ? 'Switch to list layout' : 'Switch to card layout'}" aria-label="Toggle layout">${icon(ctx.layout === 'cards' ? 'list' : 'grid', 15)}</button>
    </div>
  </header>`
}

export function subheadHtml(ctx: RenderCtx): string {
  const views: [RenderCtx['viewMode'], string, string, number][] = [
    ['notes', 'Notes', icon('note', 13), ctx.counts?.notes ?? 0],
    ['archive', 'Archive', icon('archive', 13), ctx.counts?.archive ?? 0],
    ['trash', 'Trash', icon('trash', 13), ctx.counts?.trash ?? 0]
  ]
  const filters: [BoardFilter, string][] = [
    ['all', 'All notes'],
    ['project', 'Current project'],
    ['none', 'No project']
  ]
  const noProject = !ctx.context?.current?.workspaceId
  return `<div class="pi-subhead">
    <div class="pi-tabs" role="group" aria-label="Lifecycle view">
      ${views.map(([id, label, ic, count]) => `<button data-act="view" data-view="${id}" aria-pressed="${ctx.viewMode === id}">${ic}<span>${label}</span>${count > 0 ? `<span class="pi-tab-count">${count}</span>` : ''}</button>`).join('')}
    </div>
    <div class="pi-filters" role="group" aria-label="Project filter">
      ${filters.map(([id, label]) => `<button data-act="filter" data-filter="${id}" aria-pressed="${ctx.filter === id}"${id === 'project' && noProject ? ' disabled title="No workspace is active"' : ''}>${label}</button>`).join('')}
    </div>
  </div>`
}

export function composerAssocHtml(assocLabel: string | null, suggestedLabel?: string | null): string {
  if (assocLabel) {
    return `<div class="pi-composer-assoc" data-composer-assoc>` +
      `<span class="pi-chip" title="Linked to ${esc(assocLabel)}">${icon('branch', 11)}<span class="pi-chip-label">${esc(assocLabel)}</span><button type="button" data-act="composer-assoc-clear" title="Don't link to a project" aria-label="Remove project association">${icon('close', 11)}</button></span>` +
      `<button type="button" class="pi-composer-assoc-add" data-act="composer-assoc-pick" title="Choose another project / worktree" aria-label="Choose project or worktree">${icon('plus', 11)}</button>` +
      `</div>`
  }
  return `<div class="pi-composer-assoc" data-composer-assoc>` +
    `<button type="button" class="pi-chip pi-chip-ghost" data-act="composer-assoc-pick" title="${suggestedLabel ? `Choose a project / worktree (current: ${esc(suggestedLabel)})` : 'Choose a project / worktree'}">${icon('plus', 11)}<span class="pi-chip-label">Add project</span></button>` +
    `</div>`
}

export function composerHtml(
  open: boolean,
  draft: { title: string; body: string; color?: NoteColorId },
  assocLabel: string | null,
  suggestedLabel?: string | null
): string {
  if (!open) {
    return `<div class="pi-composer-wrap"><div class="pi-composer pi-composer-placeholder" data-act="new-note" role="button" tabindex="0" aria-label="Take a note"><span class="pi-composer-plus">${icon('plus', 13)}</span><span>Take a note...</span>${assocLabel ? `<span class="pi-composer-placeholder-hint">${icon('branch', 11)}${esc(assocLabel)}</span>` : ''}</div></div>`
  }
  const color = draft.color ?? 'default'
  const colorDots = PALETTE.map(
    (entry) =>
      `<button type="button" class="pi-composer-dot${entry.id === 'default' ? ' default' : ''}" data-act="composer-color" data-color="${entry.id}" role="radio" aria-checked="${entry.id === color}" title="${esc(entry.label)}" aria-label="${esc(entry.label)}"></button>`
  ).join('')
  return `<div class="pi-composer-wrap"><div class="pi-composer" data-composer data-color="${esc(color)}">
    <input class="pi-title" data-field="title" placeholder="Title" aria-label="Note title" value="${esc(draft.title)}">
    <textarea class="pi-body" data-field="body" placeholder="Take a note..." aria-label="Note body" rows="2"></textarea>
    <div class="pi-composer-foot">
      ${composerAssocHtml(assocLabel, suggestedLabel)}
      <div class="pi-composer-colors" role="radiogroup" aria-label="Note color">${colorDots}</div>
      <button class="pi-btn primary" data-act="composer-done">Done</button>
    </div>
  </div></div>`
}

export function visibleNotes(notes: Note[], ctx: RenderCtx): Note[] {
  const state = ctx.viewMode === 'notes' ? 'active' : ctx.viewMode === 'archive' ? 'archived' : 'trashed'
  return sortNotes(notes.filter((n) => n.state === state && matchesSearch(n, ctx.query) && applyFilter(n, ctx.filter, ctx.currentProject)))
}

export function boardHtml(notes: Note[], ctx: RenderCtx, resolve: (n: Note) => { projectAvailable: boolean; workspaceAvailable: boolean }): string {
  const visible = visibleNotes(notes, ctx)
  const empty = emptyStateHtml(ctx, notes)
  if (empty && visible.length === 0) return empty
  const sections: string[] = []
  if (ctx.viewMode === 'notes') {
    const pinned = visible.filter((n) => n.pinned)
    const others = visible.filter((n) => !n.pinned)
    if (pinned.length > 0) sections.push(`<div class="pi-section-label">${icon('pin', 11)} Pinned</div><div class="${ctx.layout === 'list' ? 'pi-list' : 'pi-cols'}" data-section="pinned">${pinned.map((n) => noteCardHtml(n, ctx, resolve(n))).join('')}</div>`)
    if (others.length > 0) sections.push(`${pinned.length > 0 ? '<div class="pi-section-label">Others</div>' : ''}<div class="${ctx.layout === 'list' ? 'pi-list' : 'pi-cols'}" data-section="others">${others.map((n) => noteCardHtml(n, ctx, resolve(n))).join('')}</div>`)
  } else {
    sections.push(`<div class="${ctx.layout === 'list' ? 'pi-list' : 'pi-cols'}">${visible.map((n) => noteCardHtml(n, ctx, resolve(n))).join('')}</div>`)
  }
  return sections.join('')
}

export function emptyStateHtml(ctx: RenderCtx, allNotes: Note[]): string {
  const label = ctx.viewMode === 'notes' ? 'No notes yet' : ctx.viewMode === 'archive' ? 'No archived notes' : 'Trash is empty'
  const desc =
    ctx.viewMode === 'notes'
      ? ctx.query || ctx.filter !== 'all'
        ? 'No matching notes.'
        : 'Take a note above — it stays on this machine.'
      : ctx.query
        ? 'No matching notes.'
        : ''
  void allNotes
  return `<div class="pi-empty"><div class="pi-empty-icon">${icon(ctx.viewMode === 'trash' ? 'trash' : ctx.viewMode === 'archive' ? 'archive' : 'note', 22)}</div><p>${esc(label)}</p>${desc ? `<div class="pi-empty-desc">${esc(desc)}</div>` : ''}</div>`
}

export function menuHtml(note: Note, ctx: RenderCtx): string {
  if (ctx.viewMode === 'trash') {
    return `<div class="pi-pop" role="menu" style="display:block">
      <button class="pi-menu-item" data-act="restore" data-id="${esc(note.id)}">${icon('restore', 14)} Restore</button>
      <button class="pi-menu-item danger" data-act="destroy" data-id="${esc(note.id)}">${icon('trash', 14)} Delete forever</button>
    </div>`
  }
  if (ctx.viewMode === 'archive') {
    return `<div class="pi-pop" role="menu" style="display:block">
      <button class="pi-menu-item" data-act="assoc" data-id="${esc(note.id)}">${icon('branch', 14)} Edit project / worktree</button>
      <button class="pi-menu-item" data-act="duplicate" data-id="${esc(note.id)}">${icon('copy', 14)} Duplicate note</button>
      <button class="pi-menu-item" data-act="copy" data-id="${esc(note.id)}">${icon('copy', 14)} Copy note content</button>
      <div class="pi-menu-sep"></div>
      <button class="pi-menu-item" data-act="unarchive" data-id="${esc(note.id)}">${icon('archive', 14)} Unarchive</button>
      <button class="pi-menu-item danger" data-act="delete" data-id="${esc(note.id)}">${icon('trash', 14)} Delete</button>
    </div>`
  }
  return `<div class="pi-pop" role="menu" style="display:block">
    <button class="pi-menu-item" data-act="assoc" data-id="${esc(note.id)}">${icon('branch', 14)} Edit project / worktree</button>
    <button class="pi-menu-item" data-act="duplicate" data-id="${esc(note.id)}">${icon('copy', 14)} Duplicate note</button>
    <button class="pi-menu-item" data-act="copy" data-id="${esc(note.id)}">${icon('copy', 14)} Copy note content</button>
    <div class="pi-menu-sep"></div>
    <button class="pi-menu-item" data-act="archive" data-id="${esc(note.id)}">${icon('archive', 14)} Archive</button>
    <button class="pi-menu-item danger" data-act="delete" data-id="${esc(note.id)}">${icon('trash', 14)} Delete</button>
  </div>`
}
