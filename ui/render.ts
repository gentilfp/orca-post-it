// Pure renderers: state -> HTML strings. All note content goes through esc(); URLs become
// <a data-href> handled by a delegated click that calls orca.shell.openExternal. No note text
// is ever interpreted as HTML or script.

import { findLinks, matchesSearch, applyFilter, sortNotes, sectionOf, type BoardFilter } from '../src/note'
import { PALETTE } from '../src/palette'
import type { ContextInfo, Note, NoteAssociation, StorageState } from '../src/types'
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
  view: 'panel' | 'board'
  viewMode: 'notes' | 'archive' | 'trash'
  filter: BoardFilter
  query: string
  layout: 'cards' | 'list'
  context: ContextInfo | null
  storage: StorageState | null
  searching: boolean
  currentProject: { id: string; remote?: string | null; path?: string } | null
}

export function chipHtml(assoc: NoteAssociation | null | undefined, resolved?: { projectAvailable: boolean; workspaceAvailable: boolean }): string {
  if (!assoc?.project && !assoc?.workspace) return ''
  const parts: string[] = []
  if (assoc?.project) {
    const unavailable = resolved && !resolved.projectAvailable
    parts.push(
      `<span class="pi-chip${unavailable ? ' unavailable' : ''}" title="${esc(unavailable ? `${assoc.project.name} (unavailable)` : assoc.project.name)}">${icon('folder', 12)}${esc(assoc.project.name)}${unavailable ? ` ${icon('warning', 11)}` : ''}</span>`
    )
  }
  if (assoc?.workspace) {
    const label = assoc.project ? assoc.workspace.name : `${assoc.workspace.name}`
    const unavailable = resolved && !resolved.workspaceAvailable
    parts.push(
      `<span class="pi-chip${unavailable ? ' unavailable' : ''}" title="${esc(assoc.workspace.branch ?? assoc.workspace.name)}${unavailable ? ' (unavailable)' : ''}">${icon('branch', 12)}${esc(label)}${unavailable ? ` ${icon('warning', 11)}` : ''}</span>`
    )
  }
  return `<div class="note-chip-row">${parts.join('')}</div>`
}

export function noteCardHtml(note: Note, ctx: RenderCtx, resolved?: { projectAvailable: boolean; workspaceAvailable: boolean }): string {
  const actions =
    ctx.viewMode === 'trash'
      ? `<button class="pi-iconbtn" data-act="restore" data-id="${esc(note.id)}" title="Restore" aria-label="Restore note">${icon('restore', 15)}</button>` +
        `<button class="pi-iconbtn danger" data-act="destroy" data-id="${esc(note.id)}" title="Delete forever" aria-label="Delete note forever">${icon('trash', 15)}</button>`
      : ctx.viewMode === 'archive'
        ? `<button class="pi-iconbtn" data-act="color" data-id="${esc(note.id)}" title="Color" aria-label="Change color">${icon('palette', 15)}</button>` +
          `<button class="pi-iconbtn" data-act="send" data-id="${esc(note.id)}" title="Send to agent" aria-label="Send note to agent">${icon('send', 15)}</button>` +
          `<button class="pi-iconbtn" data-act="unarchive" data-id="${esc(note.id)}" title="Unarchive" aria-label="Unarchive note">${icon('archive', 15)}</button>` +
          `<button class="pi-iconbtn" data-act="more" data-id="${esc(note.id)}" title="More" aria-label="More actions">${icon('more', 15)}</button>`
        : `<button class="pi-iconbtn" data-act="color" data-id="${esc(note.id)}" title="Color" aria-label="Change color">${icon('palette', 15)}</button>` +
          `<button class="pi-iconbtn" data-act="archive" data-id="${esc(note.id)}" title="Archive" aria-label="Archive note">${icon('archive', 15)}</button>` +
          `<button class="pi-iconbtn" data-act="send" data-id="${esc(note.id)}" title="Send to agent" aria-label="Send note to agent">${icon('send', 15)}</button>` +
          `<button class="pi-iconbtn" data-act="more" data-id="${esc(note.id)}" title="More" aria-label="More actions">${icon('more', 15)}</button>`
  const pin = `<button class="pi-iconbtn note-pin${note.pinned ? ' pinned' : ''}" data-act="pin" data-id="${esc(note.id)}" title="${note.pinned ? 'Unpin' : 'Pin'}" aria-label="${note.pinned ? 'Unpin note' : 'Pin note'}" aria-pressed="${note.pinned}">${icon('pin', 14)}</button>`
  const draggable = ctx.searching ? '' : ' draggable="true"'
  if (ctx.layout === 'list') {
    return `<article class="note" data-color="${esc(note.color)}" data-id="${esc(note.id)}" data-note tabindex="0"${draggable}>
      <div class="note-row">${pin}
        <div class="note-main">
          ${note.title ? `<div class="note-title">${esc(note.title)}</div>` : ''}
          <div class="note-body">${linkify(note.body)}</div>
        </div>
        ${chipHtml(note.association, resolved)}
        <div class="note-actions">${actions}</div>
      </div>
    </article>`
  }
  return `<article class="note" data-color="${esc(note.color)}" data-id="${esc(note.id)}" data-note tabindex="0"${draggable}>
    ${pin}
    ${note.title ? `<h3 class="note-title">${esc(note.title)}</h3>` : ''}
    ${note.body ? `<div class="note-body">${linkify(note.body)}</div>` : ''}
    ${chipHtml(note.association, resolved)}
    <div class="note-actions">${actions}</div>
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
    <span class="pi-brand">${icon('note', 16)}<span>Post-it</span></span>
    <label class="pi-search">${icon('search', 14)}<input type="search" data-act="search" placeholder="Search notes" aria-label="Search notes" value="${esc(ctx.query)}"></label>
    <button class="pi-iconbtn${warn ? ' pi-storage-warn' : ''}" data-act="storage" title="${warn ? `Notes folder problem: ${esc(ctx.storage?.error ?? '')}` : 'Notes folder' }" aria-label="Notes folder and storage settings">${icon(warn ? 'warning' : 'folder', 15)}</button>
    <button class="pi-iconbtn" data-act="refresh" title="Refresh from disk" aria-label="Refresh notes from disk">${icon('refresh', 15)}</button>
    ${ctx.view === 'panel' ? `<button class="pi-iconbtn" data-act="expand-board" title="Open expanded board" aria-label="Open expanded board">${icon('expand', 15)}</button>` : ''}
    <button class="pi-iconbtn" data-act="layout" title="${ctx.layout === 'cards' ? 'Switch to list layout' : 'Switch to card layout'}" aria-label="Toggle layout">${icon(ctx.layout === 'cards' ? 'list' : 'grid', 15)}</button>
  </header>`
}

export function subheadHtml(ctx: RenderCtx): string {
  const views: [string, string, string][] = [
    ['notes', 'Notes', icon('note', 13)],
    ['archive', 'Archive', icon('archive', 13)],
    ['trash', 'Trash', icon('trash', 13)]
  ]
  const filters: [BoardFilter, string][] = [
    ['all', 'All notes'],
    ['project', 'Current project'],
    ['none', 'No project']
  ]
  const noProject = !ctx.context?.current?.workspaceId
  return `<div class="pi-subhead">
    <span class="pi-seg" role="group" aria-label="Lifecycle view">
      ${views.map(([id, label, ic]) => `<button data-act="view" data-view="${id}" aria-pressed="${ctx.viewMode === id}">${ic} ${label}</button>`).join('')}
    </span>
    <span class="pi-seg" role="group" aria-label="Project filter">
      ${filters.map(([id, label]) => `<button data-act="filter" data-filter="${id}" aria-pressed="${ctx.filter === id}"${id === 'project' && noProject ? ' disabled title="No workspace is active"' : ''}>${label}</button>`).join('')}
    </span>
  </div>`
}

export function composerHtml(open: boolean, draft: { title: string; body: string }, assocLabel: string | null): string {
  if (!open) {
    return `<div class="pi-composer-wrap"><div class="pi-composer pi-composer-placeholder" data-act="new-note" role="button" tabindex="0" aria-label="Take a note">${icon('plus', 15)}<span>Take a note...</span></div></div>`
  }
  return `<div class="pi-composer-wrap"><div class="pi-composer" data-composer>
    <input class="pi-title" data-field="title" placeholder="Title" aria-label="Note title" value="${esc(draft.title)}">
    <textarea class="pi-body" data-field="body" placeholder="Take a note..." aria-label="Note body" rows="3"></textarea>
    <div class="pi-composer-foot">
      ${assocLabel ? `<span class="pi-chip" title="New notes inherit this project/worktree">${icon('branch', 12)}${esc(assocLabel)}</span>` : ''}
      <button class="pi-btn" data-act="composer-done">Done</button>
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
    if (pinned.length > 0) sections.push(`<div class="pi-section-label">Pinned</div><div class="${ctx.layout === 'list' ? 'pi-list' : 'pi-cols'}" data-section="pinned">${pinned.map((n) => noteCardHtml(n, ctx, resolve(n))).join('')}</div>`)
    if (others.length > 0) sections.push(`<div class="pi-section-label">${pinned.length > 0 ? 'Others' : ''}</div><div class="${ctx.layout === 'list' ? 'pi-list' : 'pi-cols'}" data-section="others">${others.map((n) => noteCardHtml(n, ctx, resolve(n))).join('')}</div>`)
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
  return `<div class="pi-empty">${icon(ctx.viewMode === 'trash' ? 'trash' : ctx.viewMode === 'archive' ? 'archive' : 'note', 28)}<p>${esc(label)}${desc ? `<br>${esc(desc)}` : ''}</p></div>`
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
