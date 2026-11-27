// Post-it styles. Colors come from Orca's frame variables (--orca-*) and switch with the
// light/dark class on <html>; note colors have explicit light and dark pairs.
export const css = `
:root {
  --pi-radius: 10px;
  --pi-gap: 10px;
  --pi-font: var(--orca-font-sans, system-ui, -apple-system, "Segoe UI", sans-serif);
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; height: 100%; }
body {
  font-family: var(--pi-font);
  font-size: 13px;
  line-height: 1.45;
  color: var(--orca-foreground);
  background: var(--orca-background);
  overflow: hidden;
}
.pi-app { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.pi-scroll { overflow-y: auto; min-height: 0; flex: 1; overscroll-behavior: contain; }

/* ---------- header ---------- */
.pi-header {
  display: flex; align-items: center; gap: 6px;
  padding: 8px 10px 6px;
  border-bottom: 1px solid var(--orca-border);
  flex: none;
}
.pi-brand { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 13px; color: var(--orca-foreground); margin-right: 2px; }
.pi-brand .pi-icon { color: var(--orca-muted-foreground); }
.pi-search {
  flex: 1; min-width: 0;
  display: flex; align-items: center; gap: 6px;
  background: var(--orca-muted);
  border: 1px solid transparent;
  border-radius: 8px;
  padding: 4px 8px;
  color: var(--orca-muted-foreground);
}
.pi-search:focus-within { border-color: var(--orca-ring); color: var(--orca-foreground); background: var(--orca-background); }
.pi-search input {
  flex: 1; min-width: 0; border: 0; outline: 0; background: transparent;
  color: var(--orca-foreground); font: inherit; font-size: 13px;
}
.pi-search input::placeholder { color: var(--orca-muted-foreground); }
.pi-iconbtn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 26px; flex: none;
  border: 0; border-radius: 7px; background: transparent; color: var(--orca-muted-foreground);
  cursor: pointer; padding: 0;
}
.pi-iconbtn:hover { background: var(--orca-accent); color: var(--orca-foreground); }
.pi-iconbtn:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.pi-iconbtn[aria-pressed="true"] { background: var(--orca-accent); color: var(--orca-foreground); }
.pi-iconbtn.danger:hover { color: var(--orca-destructive); }

/* ---------- view tabs + filters ---------- */
.pi-subhead { display: flex; align-items: center; gap: 4px; padding: 6px 10px 0; flex: none; flex-wrap: wrap; }
.pi-seg { display: inline-flex; background: var(--orca-muted); border-radius: 8px; padding: 2px; gap: 2px; }
.pi-seg button {
  border: 0; background: transparent; color: var(--orca-muted-foreground);
  font: inherit; font-size: 12px; padding: 3px 9px; border-radius: 6px; cursor: pointer; white-space: nowrap;
}
.pi-seg button[aria-pressed="true"] { background: var(--orca-background); color: var(--orca-foreground); box-shadow: 0 1px 2px rgba(0,0,0,.12); }
.pi-seg button:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.pi-seg button:disabled { opacity: .45; cursor: default; }
.pi-subhead .spacer { flex: 1; }

/* ---------- composer ---------- */
.pi-composer-wrap { padding: 10px 10px 4px; flex: none; }
.pi-composer {
  background: var(--orca-card);
  border: 1px solid var(--orca-border);
  border-radius: var(--pi-radius);
  box-shadow: 0 1px 2px rgba(0,0,0,.06), 0 2px 8px rgba(0,0,0,.05);
  padding: 10px 12px;
}
.pi-composer-placeholder {
  color: var(--orca-muted-foreground); cursor: text; padding: 2px 0; user-select: none;
  display: flex; align-items: center; gap: 8px;
}
.pi-composer input.pi-title, .pi-composer textarea.pi-body, .pi-dlg input.pi-title, .pi-dlg textarea.pi-body {
  width: 100%; border: 0; outline: 0; background: transparent; color: var(--orca-foreground);
  font: inherit; resize: none;
}
.pi-composer input.pi-title, .pi-dlg input.pi-title { font-weight: 600; font-size: 13.5px; margin-bottom: 4px; }
.pi-composer textarea.pi-body, .pi-dlg textarea.pi-body { font-size: 13px; line-height: 1.45; min-height: 20px; }
.pi-composer textarea.pi-body { max-height: 40vh; }
.pi-composer-foot { display: flex; align-items: center; gap: 4px; margin-top: 8px; }
.pi-composer-foot .pi-chip { margin-right: auto; }
.pi-btn {
  border: 0; background: transparent; color: var(--orca-muted-foreground); font: inherit; font-size: 12.5px;
  padding: 4px 10px; border-radius: 7px; cursor: pointer;
}
.pi-btn:hover { background: var(--orca-accent); color: var(--orca-foreground); }
.pi-btn:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.pi-btn.primary { background: var(--orca-primary); color: var(--orca-primary-foreground); }
.pi-btn.primary:hover { opacity: .9; }
.pi-btn.danger { color: var(--orca-destructive); }
.pi-btn:disabled { opacity: .5; cursor: default; }

/* ---------- chips ---------- */
.pi-chip {
  display: inline-flex; align-items: center; gap: 4px; max-width: 100%;
  font-size: 11px; color: var(--orca-muted-foreground);
  background: var(--orca-muted); border-radius: 999px; padding: 2px 8px 2px 6px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.pi-chip .pi-icon { flex: none; }
.pi-chip.unavailable { color: var(--orca-destructive); }
.pi-chip button { border: 0; background: none; color: inherit; cursor: pointer; padding: 0 0 0 2px; display: inline-flex; }

/* ---------- board ---------- */
.pi-board { padding: 8px 10px 24px; }
.pi-cols { columns: 240px; column-gap: var(--pi-gap); }
.pi-app[data-view="panel"] .pi-cols { columns: 200px; }
.pi-section-label {
  font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase;
  color: var(--orca-muted-foreground); margin: 10px 2px 6px;
}
.pi-section-label:first-child { margin-top: 2px; }

/* ---------- note cards ---------- */
.note {
  position: relative;
  break-inside: avoid;
  margin: 0 0 var(--pi-gap);
  background: var(--note-bg, var(--orca-card));
  color: var(--note-fg, var(--orca-foreground));
  border: 1px solid var(--note-border, var(--orca-border));
  border-radius: var(--pi-radius);
  padding: 10px 12px 8px;
  box-shadow: 0 1px 2px rgba(0,0,0,.05);
  cursor: pointer;
  transition: box-shadow .12s ease;
}
.note:hover { box-shadow: 0 2px 8px rgba(0,0,0,.10); }
.note:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.note.dragging { opacity: .5; }
.note.drop-before { box-shadow: 0 -3px 0 0 var(--orca-primary), 0 1px 2px rgba(0,0,0,.05); }
.note.drop-after { box-shadow: 0 3px 0 0 var(--orca-primary), 0 1px 2px rgba(0,0,0,.05); }
.note[data-color="default"] { --note-bg: var(--orca-card); --note-fg: var(--orca-foreground); --note-border: var(--orca-border); }
.note[data-color="yellow"] { --note-bg: #FFF0AE; --note-fg: #3d3413; --note-border: rgba(0,0,0,.08); }
.note[data-color="orange"] { --note-bg: #FADAC4; --note-fg: #4a2c17; --note-border: rgba(0,0,0,.08); }
.note[data-color="green"]  { --note-bg: #DDF1D8; --note-fg: #1d3319; --note-border: rgba(0,0,0,.08); }
.note[data-color="blue"]   { --note-bg: #D8E9FC; --note-fg: #16283d; --note-border: rgba(0,0,0,.08); }
.note[data-color="purple"] { --note-bg: #E8DEF8; --note-fg: #2c1e40; --note-border: rgba(0,0,0,.08); }
.note[data-color="pink"]   { --note-bg: #F6DCE5; --note-fg: #3d1f2a; --note-border: rgba(0,0,0,.08); }
.note[data-color="gray"]   { --note-bg: #E7E8EB; --note-fg: #26272b; --note-border: rgba(0,0,0,.08); }
html.dark .note[data-color="yellow"] { --note-bg: #63551F; --note-fg: #f5e9c8; --note-border: rgba(255,255,255,.10); }
html.dark .note[data-color="orange"] { --note-bg: #67432D; --note-fg: #f3ddcf; --note-border: rgba(255,255,255,.10); }
html.dark .note[data-color="green"]  { --note-bg: #304B32; --note-fg: #d9ecd4; --note-border: rgba(255,255,255,.10); }
html.dark .note[data-color="blue"]   { --note-bg: #2D435C; --note-fg: #d6e5f8; --note-border: rgba(255,255,255,.10); }
html.dark .note[data-color="purple"] { --note-bg: #48365D; --note-fg: #e9def8; --note-border: rgba(255,255,255,.10); }
html.dark .note[data-color="pink"]   { --note-bg: #603747; --note-fg: #f6dbe4; --note-border: rgba(255,255,255,.10); }
html.dark .note[data-color="gray"]   { --note-bg: #42454C; --note-fg: #e8e9ec; --note-border: rgba(255,255,255,.10); }
html.dark .note[data-color="default"] { --note-bg: #25282D; --note-fg: var(--orca-foreground); --note-border: var(--orca-border); }

.note-title { font-weight: 600; font-size: 13.5px; margin: 0 22px 4px 0; white-space: pre-wrap; word-break: break-word; }
.note-body { white-space: pre-wrap; word-break: break-word; margin: 0; font-size: 13px; }
.note-body:empty { display: none; }
.note-body a, .pi-dlg-body a { color: inherit; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
.note-pin {
  position: absolute; top: 6px; right: 6px;
  border: 0; background: transparent; color: var(--note-fg, var(--orca-muted-foreground));
  width: 24px; height: 24px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; opacity: .55;
}
.note-pin:hover { background: rgba(127,127,127,.18); opacity: 1; }
.note-pin:focus-visible { outline: 2px solid var(--orca-ring); opacity: 1; }
.note-pin.pinned { opacity: 1; }
.note-chip-row { margin-top: 8px; display: flex; gap: 4px; flex-wrap: wrap; }
.note-chip-row .pi-chip { background: rgba(127,127,127,.16); color: var(--note-fg, var(--orca-muted-foreground)); }
.note-chip-row .pi-chip.unavailable { color: #e5484d; }
html.dark .note-chip-row .pi-chip.unavailable { color: #ff8589; }
.note-actions { display: flex; align-items: center; gap: 0; margin-top: 6px; margin-left: -6px; opacity: 0; transition: opacity .1s ease; }
.note:hover .note-actions, .note:focus-within .note-actions { opacity: 1; }
@media (hover: none) { .note-actions { opacity: 1; } }
.note-actions .pi-iconbtn { width: 26px; height: 26px; color: var(--note-fg, var(--orca-muted-foreground)); opacity: .75; }
.note-actions .pi-iconbtn:hover { background: rgba(127,127,127,.18); opacity: 1; color: var(--note-fg, var(--orca-foreground)); }
.note-actions .pi-iconbtn.danger:hover { color: #e5484d; }

/* ---------- list layout ---------- */
.pi-list { display: flex; flex-direction: column; gap: 6px; }
.pi-list .note { display: block; margin: 0; padding: 8px 12px; cursor: pointer; }
.pi-list .note-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.pi-list .note-main { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 8px; }
.pi-list .note-title { margin: 0; flex: none; max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pi-list .note-body { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--note-fg, var(--orca-foreground)); opacity: .8; }
.pi-list .note-pin { position: static; order: -1; }
.pi-list .note-actions { margin: 0; opacity: 1; }

/* ---------- popovers ---------- */
.pi-pop {
  position: fixed; z-index: 60; min-width: 180px;
  background: var(--orca-popover); color: var(--orca-popover-foreground);
  border: 1px solid var(--orca-border); border-radius: 10px;
  box-shadow: 0 4px 16px rgba(0,0,0,.18); padding: 6px;
}
.pi-pop .pi-menu-item {
  display: flex; align-items: center; gap: 8px; width: 100%;
  border: 0; background: transparent; color: inherit; font: inherit; font-size: 12.5px;
  padding: 6px 8px; border-radius: 7px; cursor: pointer; text-align: left;
}
.pi-pop .pi-menu-item:hover { background: var(--orca-accent); }
.pi-pop .pi-menu-item:focus-visible { outline: 2px solid var(--orca-ring); }
.pi-pop .pi-menu-item.danger { color: var(--orca-destructive); }
.pi-pop .pi-menu-sep { height: 1px; background: var(--orca-border); margin: 4px 6px; }
.pi-swatches { display: flex; flex-wrap: wrap; gap: 6px; padding: 6px; max-width: 196px; }
.pi-swatch {
  width: 24px; height: 24px; border-radius: 50%; cursor: pointer; padding: 0;
  border: 2px solid rgba(127,127,127,.35); display: inline-flex; align-items: center; justify-content: center; color: transparent;
}
.pi-swatch:hover { transform: scale(1.1); }
.pi-swatch:focus-visible { outline: 2px solid var(--orca-ring); }
.pi-swatch[aria-checked="true"] { color: rgba(0,0,0,.65); border-color: var(--orca-ring); }
html.dark .pi-swatch[aria-checked="true"] { color: rgba(255,255,255,.8); }
.pi-swatch.default { background: var(--orca-card); }
.pi-swatch[data-color="yellow"] { background: #FFF0AE; }
.pi-swatch[data-color="orange"] { background: #FADAC4; }
.pi-swatch[data-color="green"] { background: #DDF1D8; }
.pi-swatch[data-color="blue"] { background: #D8E9FC; }
.pi-swatch[data-color="purple"] { background: #E8DEF8; }
.pi-swatch[data-color="pink"] { background: #F6DCE5; }
.pi-swatch[data-color="gray"] { background: #E7E8EB; }
html.dark .pi-swatch[data-color="yellow"] { background: #63551F; }
html.dark .pi-swatch[data-color="orange"] { background: #67432D; }
html.dark .pi-swatch[data-color="green"] { background: #304B32; }
html.dark .pi-swatch[data-color="blue"] { background: #2D435C; }
html.dark .pi-swatch[data-color="purple"] { background: #48365D; }
html.dark .pi-swatch[data-color="pink"] { background: #603747; }
html.dark .pi-swatch[data-color="gray"] { background: #42454C; }

/* ---------- dialogs ---------- */
.pi-dlg {
  border: 1px solid var(--orca-border); border-radius: 12px;
  background: var(--orca-popover); color: var(--orca-popover-foreground);
  padding: 0; width: min(560px, calc(100vw - 32px)); max-height: calc(100vh - 48px);
  box-shadow: 0 12px 40px rgba(0,0,0,.3);
}
.pi-dlg::backdrop { background: rgba(0,0,0,.35); }
.pi-dlg-inner { display: flex; flex-direction: column; max-height: calc(100vh - 48px); }
.pi-dlg-head { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--orca-border); }
.pi-dlg-head h2 { font-size: 13.5px; margin: 0; flex: 1; font-weight: 600; }
.pi-dlg-body { padding: 12px; overflow-y: auto; min-height: 0; }
.pi-dlg-foot { display: flex; align-items: center; gap: 6px; padding: 10px 12px; border-top: 1px solid var(--orca-border); flex-wrap: wrap; }
.pi-dlg-foot .spacer { flex: 1; }
.pi-dlg textarea.pi-body { background: var(--orca-background); border: 1px solid var(--orca-border); border-radius: 8px; padding: 8px 10px; min-height: 120px; max-height: 40vh; }
.pi-dlg input.pi-title { background: var(--orca-background); border: 1px solid var(--orca-border); border-radius: 8px; padding: 7px 10px; }
.pi-field { margin-bottom: 10px; }
.pi-field > label { display: block; font-size: 11.5px; font-weight: 600; color: var(--orca-muted-foreground); margin-bottom: 4px; }
.pi-field select, .pi-field input[type="text"] {
  width: 100%; font: inherit; font-size: 13px; color: var(--orca-foreground);
  background: var(--orca-background); border: 1px solid var(--orca-input); border-radius: 8px; padding: 6px 8px;
}
.pi-field select:focus-visible, .pi-field input:focus-visible, .pi-dlg textarea:focus-visible, .pi-dlg input.pi-title:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 0; border-color: var(--orca-ring); }
.pi-note-preview {
  background: var(--note-bg, var(--orca-muted)); border: 1px solid var(--note-border, var(--orca-border));
  border-radius: 8px; padding: 8px 10px; margin-bottom: 10px; font-size: 12.5px; white-space: pre-wrap; word-break: break-word; max-height: 96px; overflow: auto;
}
.pi-radio-row {
  display: flex; align-items: center; gap: 8px; padding: 7px 8px; border-radius: 8px; cursor: pointer; border: 1px solid transparent;
}
.pi-radio-row:hover { background: var(--orca-accent); }
.pi-radio-row.selected { border-color: var(--orca-ring); background: var(--orca-accent); }
.pi-radio-row .pi-radio-main { flex: 1; min-width: 0; }
.pi-radio-row .pi-radio-title { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pi-radio-row .pi-radio-sub { font-size: 11.5px; color: var(--orca-muted-foreground); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pi-badge { font-size: 10.5px; border-radius: 999px; padding: 1px 7px; background: var(--orca-muted); color: var(--orca-muted-foreground); flex: none; }
.pi-badge.working { background: rgba(70,130,230,.18); color: #4a7fd4; }
html.dark .pi-badge.working { color: #8ab4f8; }
.pi-badge.blocked, .pi-badge.danger { background: rgba(229,72,77,.15); color: #d33d42; }
html.dark .pi-badge.blocked, html.dark .pi-badge.danger { color: #ff8589; }
.pi-badge.ok { background: rgba(60,160,90,.15); color: #2e7d4f; }
html.dark .pi-badge.ok { color: #6fce93; }
.pi-empty { text-align: center; color: var(--orca-muted-foreground); padding: 36px 16px; }
.pi-empty .pi-icon { opacity: .5; }
.pi-empty p { margin: 8px 0 0; font-size: 12.5px; }
.pi-error-text { color: var(--orca-destructive); font-size: 12.5px; margin: 6px 0 0; white-space: pre-wrap; }
.pi-hint { color: var(--orca-muted-foreground); font-size: 11.5px; margin: 4px 0 0; }

/* ---------- toast ---------- */
.pi-toast-zone { position: fixed; left: 10px; right: 10px; bottom: 12px; z-index: 80; display: flex; flex-direction: column; gap: 6px; align-items: center; pointer-events: none; }
.pi-toast {
  pointer-events: auto;
  display: flex; align-items: center; gap: 10px;
  background: var(--orca-foreground); color: var(--orca-background);
  border-radius: 9px; padding: 8px 12px; font-size: 12.5px;
  box-shadow: 0 6px 20px rgba(0,0,0,.3); max-width: 100%;
}
.pi-toast button { border: 0; background: none; color: inherit; font: inherit; font-weight: 600; cursor: pointer; text-decoration: underline; padding: 0; }
.pi-toast.error { background: var(--orca-destructive); color: var(--orca-destructive-foreground); }

/* ---------- storage status ---------- */
.pi-storage-warn { color: var(--orca-destructive); }

/* ---------- misc ---------- */
.pi-scroll::-webkit-scrollbar, .pi-dlg-body::-webkit-scrollbar { width: 10px; }
.pi-scroll::-webkit-scrollbar-thumb, .pi-dlg-body::-webkit-scrollbar-thumb { background: var(--orca-muted); border-radius: 5px; border: 2px solid var(--orca-background); }
.pi-kbd { font-family: var(--orca-font-mono, monospace); font-size: 11px; background: var(--orca-muted); border-radius: 4px; padding: 0 4px; }
@media (prefers-reduced-motion: reduce) {
  * { transition: none !important; animation: none !important; }
}
`
