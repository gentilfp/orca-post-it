// Post-it styles. Colors come from Orca's frame variables (--orca-*) and switch with the
// light/dark class on <html>; note colors have explicit light and dark pairs.
export const css = `
:root {
  --pi-radius: 12px;
  --pi-radius-sm: 8px;
  --pi-gap: 10px;
  --pi-pad-x: 12px;
  --pi-font: var(--orca-font-sans, system-ui, -apple-system, "Segoe UI", sans-serif);
  --pi-shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.06), 0 1px 1px rgba(0, 0, 0, 0.04);
  --pi-shadow-md: 0 4px 14px rgba(0, 0, 0, 0.10), 0 1px 3px rgba(0, 0, 0, 0.06);
  --pi-shadow-lg: 0 16px 44px rgba(0, 0, 0, 0.28), 0 2px 8px rgba(0, 0, 0, 0.12);
  --pi-select-arrow: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
}
html.dark {
  --pi-shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.24), 0 1px 1px rgba(0, 0, 0, 0.16);
  --pi-shadow-md: 0 6px 18px rgba(0, 0, 0, 0.34), 0 1px 3px rgba(0, 0, 0, 0.22);
  --pi-shadow-lg: 0 18px 48px rgba(0, 0, 0, 0.52), 0 2px 10px rgba(0, 0, 0, 0.28);
}

* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; height: 100%; }
body {
  font-family: var(--pi-font);
  font-size: 13px;
  line-height: 1.48;
  color: var(--orca-foreground);
  background: var(--orca-background);
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
}
.pi-app { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.pi-scroll { overflow-y: auto; min-height: 0; flex: 1; overscroll-behavior: contain; }

/* ---------- header ---------- */
.pi-header {
  display: flex; align-items: center; gap: 6px;
  padding: 9px var(--pi-pad-x) 8px;
  border-bottom: 1px solid var(--orca-border);
  flex: none;
  background: var(--orca-background);
}
.pi-brand {
  display: inline-flex; align-items: center; gap: 7px;
  font-weight: 650; font-size: 13px; letter-spacing: -0.01em;
  color: var(--orca-foreground); margin-right: 4px; flex: none; user-select: none;
}
.pi-brand-mark {
  display: inline-flex; align-items: center; justify-content: center;
  width: 22px; height: 22px; border-radius: 6px;
  background: #FFE58A; color: #544209;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.55), 0 1px 2px rgba(0, 0, 0, 0.12);
}
html.dark .pi-brand-mark {
  background: #6D5B20; color: #FBE9A6;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 1px 2px rgba(0, 0, 0, 0.3);
}
.pi-search {
  flex: 1; min-width: 0;
  display: flex; align-items: center; gap: 6px;
  background: var(--orca-muted);
  border: 1px solid transparent;
  border-radius: 9px;
  padding: 4px 8px 4px 9px;
  height: 30px;
  color: var(--orca-muted-foreground);
  transition: border-color 0.14s ease, background 0.14s ease, box-shadow 0.14s ease;
}
.pi-search:focus-within {
  border-color: var(--orca-ring);
  color: var(--orca-foreground);
  background: var(--orca-background);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--orca-ring) 18%, transparent);
}
.pi-search input {
  flex: 1; min-width: 0; border: 0; outline: 0; background: transparent;
  color: var(--orca-foreground); font: inherit; font-size: 12.5px;
}
.pi-search input::placeholder { color: var(--orca-muted-foreground); opacity: 0.85; }
.pi-search input::-webkit-search-cancel-button { -webkit-appearance: none; }
.pi-search-clear {
  display: inline-flex; align-items: center; justify-content: center;
  width: 18px; height: 18px; border: 0; border-radius: 999px; padding: 0;
  background: transparent; color: var(--orca-muted-foreground); cursor: pointer; flex: none;
}
.pi-search-clear:hover { background: var(--orca-accent); color: var(--orca-foreground); }
.pi-header-actions { display: inline-flex; align-items: center; gap: 2px; flex: none; }
.pi-header-sep { width: 1px; height: 16px; background: var(--orca-border); margin: 0 3px; flex: none; }

.pi-iconbtn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; flex: none;
  border: 0; border-radius: 7px; background: transparent; color: var(--orca-muted-foreground);
  cursor: pointer; padding: 0;
  transition: background 0.12s ease, color 0.12s ease;
}
.pi-iconbtn:hover { background: var(--orca-accent); color: var(--orca-foreground); }
.pi-iconbtn:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.pi-iconbtn[aria-pressed="true"] { background: var(--orca-accent); color: var(--orca-foreground); }
.pi-iconbtn.danger:hover { color: var(--orca-destructive); }

/* ---------- view tabs + filters ---------- */
.pi-subhead {
  display: flex; align-items: center; justify-content: space-between;
  gap: 8px 12px; padding: 0 var(--pi-pad-x);
  border-bottom: 1px solid var(--orca-border);
  flex: none; flex-wrap: wrap;
  background: var(--orca-background);
}
.pi-tabs {
  display: inline-flex; align-items: center; gap: 2px;
  margin-bottom: -1px;
}
.pi-tabs button {
  position: relative;
  display: inline-flex; align-items: center; gap: 5px;
  border: 0; background: transparent; color: var(--orca-muted-foreground);
  font: inherit; font-size: 12px; font-weight: 500;
  padding: 8px 8px 7px; cursor: pointer; white-space: nowrap;
  border-bottom: 2px solid transparent;
  transition: color 0.12s ease, border-color 0.12s ease;
}
.pi-tabs button:hover { color: var(--orca-foreground); }
.pi-tabs button[aria-pressed="true"] {
  color: var(--orca-foreground); font-weight: 600;
  border-bottom-color: var(--orca-foreground);
}
.pi-tabs button:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: -2px; border-radius: 6px; }
.pi-tab-count {
  font-size: 10.5px; font-weight: 500; line-height: 1;
  padding: 2px 5px; border-radius: 999px;
  background: var(--orca-muted); color: var(--orca-muted-foreground);
}
.pi-tabs button[aria-pressed="true"] .pi-tab-count {
  background: var(--orca-accent); color: var(--orca-foreground);
}

.pi-filters {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 5px 0;
}
.pi-filters button {
  border: 1px solid transparent; background: transparent;
  color: var(--orca-muted-foreground);
  font: inherit; font-size: 11.5px; font-weight: 500;
  padding: 3px 8px; border-radius: 999px; cursor: pointer; white-space: nowrap;
  transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}
.pi-filters button:hover:not(:disabled) { background: var(--orca-muted); color: var(--orca-foreground); }
.pi-filters button[aria-pressed="true"] {
  background: var(--orca-muted); color: var(--orca-foreground);
  border-color: var(--orca-border);
}
.pi-filters button:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.pi-filters button:disabled { opacity: 0.4; cursor: default; }

/* ---------- composer ---------- */
.pi-composer-wrap { padding: 12px var(--pi-pad-x) 4px; flex: none; }
.pi-composer {
  background: var(--note-bg, var(--orca-card));
  color: var(--note-fg, var(--orca-foreground));
  border: 1px solid var(--note-border, var(--orca-border));
  border-radius: var(--pi-radius);
  box-shadow: var(--pi-shadow-sm);
  padding: 11px 13px 10px;
  transition: border-color 0.14s ease, box-shadow 0.14s ease, background 0.16s ease;
}
.pi-composer[data-composer] {
  box-shadow: var(--pi-shadow-md);
  border-color: color-mix(in srgb, var(--orca-ring) 45%, var(--orca-border));
}
.pi-composer-placeholder {
  color: var(--orca-muted-foreground); cursor: text; padding: 8px 11px; user-select: none;
  display: flex; align-items: center; gap: 9px;
}
.pi-composer-placeholder:hover {
  border-color: color-mix(in srgb, var(--orca-foreground) 22%, var(--orca-border));
  box-shadow: var(--pi-shadow-md);
  color: var(--orca-foreground);
}
.pi-composer-placeholder:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.pi-composer-plus {
  display: inline-flex; align-items: center; justify-content: center;
  width: 22px; height: 22px; border-radius: 6px;
  background: var(--orca-muted); color: var(--orca-foreground); flex: none;
  transition: background 0.12s ease;
}
.pi-composer-placeholder:hover .pi-composer-plus { background: var(--orca-accent); }
.pi-composer-placeholder-hint {
  margin-left: auto; font-size: 11px; color: var(--orca-muted-foreground); opacity: 0.7;
  display: inline-flex; align-items: center; gap: 4px; max-width: 45%;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.pi-composer input.pi-title, .pi-composer textarea.pi-body, .pi-dlg input.pi-title, .pi-dlg textarea.pi-body {
  width: 100%; border: 0; outline: 0; background: transparent; color: inherit;
  font: inherit; resize: none;
}
.pi-composer input.pi-title::placeholder, .pi-composer textarea.pi-body::placeholder {
  color: currentColor; opacity: 0.45;
}
.pi-composer input.pi-title, .pi-dlg input.pi-title {
  font-weight: 600; font-size: 14px; letter-spacing: -0.01em; margin-bottom: 5px;
}
.pi-composer textarea.pi-body, .pi-dlg textarea.pi-body {
  font-size: 13px; line-height: 1.5; min-height: 22px;
}
.pi-composer textarea.pi-body { max-height: 36vh; }
.pi-composer-foot {
  display: flex; align-items: center; gap: 6px; margin-top: 8px; padding-top: 8px;
  border-top: 1px solid rgba(127, 127, 127, 0.14);
  flex-wrap: wrap;
}
.pi-composer-assoc {
  display: inline-flex; align-items: center; gap: 4px; margin-right: auto; min-width: 0; max-width: 100%;
}
.pi-composer-assoc-add {
  display: inline-flex; align-items: center; justify-content: center;
  width: 20px; height: 20px; border-radius: 6px; padding: 0; flex: none;
  border: 1px dashed var(--orca-border); background: transparent;
  color: var(--orca-muted-foreground); cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}
.pi-composer-assoc-add:hover {
  background: var(--orca-muted); color: var(--orca-foreground); border-color: var(--orca-muted-foreground);
}
.pi-composer-assoc-add:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.pi-composer-colors { display: inline-flex; align-items: center; gap: 4px; }
.pi-composer-dot {
  width: 15px; height: 15px; border-radius: 50%; padding: 0; cursor: pointer;
  border: 1.5px solid rgba(127, 127, 127, 0.35);
  transition: transform 0.1s ease, border-color 0.1s ease;
}
.pi-composer-dot:hover { transform: scale(1.16); }
.pi-composer-dot[aria-checked="true"] {
  border-color: var(--orca-foreground); transform: scale(1.14);
  box-shadow: 0 0 0 1.5px var(--orca-background);
}

.pi-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  border: 1px solid transparent; background: transparent; color: var(--orca-muted-foreground);
  font: inherit; font-size: 12.5px; font-weight: 500;
  padding: 5px 11px; border-radius: 8px; cursor: pointer; white-space: nowrap;
  transition: background 0.12s ease, color 0.12s ease, opacity 0.12s ease, border-color 0.12s ease;
}
.pi-btn:hover:not(:disabled) { background: var(--orca-accent); color: var(--orca-foreground); }
.pi-btn:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.pi-btn.secondary { background: var(--orca-muted); color: var(--orca-foreground); border-color: var(--orca-border); }
.pi-btn.secondary:hover:not(:disabled) { background: var(--orca-accent); }
.pi-btn.primary { background: var(--orca-primary); color: var(--orca-primary-foreground); }
.pi-btn.primary:hover:not(:disabled) { opacity: 0.9; }
.pi-btn.danger { color: var(--orca-destructive); }
.pi-btn.danger:hover:not(:disabled) { background: rgba(229, 72, 77, 0.12); color: var(--orca-destructive); }
.pi-btn:disabled { opacity: 0.45; cursor: default; }

/* ---------- chips ---------- */
.pi-chip {
  display: inline-flex; align-items: center; gap: 4px; max-width: 100%;
  font-size: 11px; font-weight: 500; line-height: 1.3;
  color: var(--orca-muted-foreground);
  background: var(--orca-muted); border-radius: 6px; padding: 2.5px 8px 2.5px 6px;
  min-width: 0;
}
.pi-chip-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pi-chip .pi-icon { flex: none; opacity: 0.8; }
.pi-chip.unavailable { color: var(--orca-destructive); }
.pi-chip button {
  border: 0; background: none; color: inherit; cursor: pointer;
  padding: 1px; margin-left: 2px; margin-right: -3px; border-radius: 4px;
  display: inline-flex; align-items: center; justify-content: center; opacity: 0.7;
  transition: opacity 0.1s ease, background 0.1s ease;
}
.pi-chip button:hover { opacity: 1; background: rgba(127, 127, 127, 0.22); }
.pi-chip.pi-chip-ghost {
  background: transparent; border: 1px dashed var(--orca-border);
  cursor: pointer; opacity: 0.72;
  transition: opacity 0.12s ease, border-color 0.12s ease, background 0.12s ease;
}
.pi-chip.pi-chip-ghost:hover {
  opacity: 1; background: var(--orca-muted); border-color: var(--orca-muted-foreground);
}

/* ---------- board ---------- */
.pi-board-slot, .pi-board { padding: 10px var(--pi-pad-x) 28px; }
.pi-cols { columns: 190px; column-gap: var(--pi-gap); }
.pi-section-label {
  display: flex; align-items: center; gap: 6px;
  font-size: 10.5px; font-weight: 650; letter-spacing: 0.06em; text-transform: uppercase;
  color: var(--orca-muted-foreground); margin: 14px 2px 8px;
  opacity: 0.85;
}
.pi-section-label:first-child { margin-top: 2px; }
.pi-section-label:empty { display: none; }

/* ---------- note color tokens (shared by cards, composer, preview, swatches) ---------- */
[data-color="default"] { --note-bg: var(--orca-card); --note-fg: var(--orca-foreground); --note-border: var(--orca-border); --note-accent: var(--orca-muted-foreground); }
[data-color="yellow"]  { --note-bg: #FFF3B8; --note-fg: #3B300E; --note-border: rgba(120, 94, 10, 0.14); --note-accent: #C79A14; }
[data-color="orange"]  { --note-bg: #FCE0CC; --note-fg: #492813; --note-border: rgba(140, 68, 24, 0.14); --note-accent: #D66D32; }
[data-color="green"]   { --note-bg: #DCF2D7; --note-fg: #1A3317; --note-border: rgba(34, 100, 34, 0.14); --note-accent: #3F9347; }
[data-color="blue"]    { --note-bg: #D9EBFE; --note-fg: #152840; --note-border: rgba(30, 82, 148, 0.14); --note-accent: #3B82D6; }
[data-color="purple"]  { --note-bg: #EAE0FA; --note-fg: #2B1C42; --note-border: rgba(88, 50, 140, 0.14); --note-accent: #8256C9; }
[data-color="pink"]    { --note-bg: #F8DDE7; --note-fg: #3E1C2A; --note-border: rgba(145, 48, 86, 0.14); --note-accent: #CC5282; }
[data-color="gray"]    { --note-bg: #EAEBEF; --note-fg: #25272C; --note-border: rgba(60, 64, 72, 0.13); --note-accent: #7A7F8A; }

html.dark [data-color="default"] { --note-bg: #1E2024; --note-fg: var(--orca-foreground); --note-border: rgba(255, 255, 255, 0.08); --note-accent: rgba(255, 255, 255, 0.35); }
html.dark [data-color="yellow"]  { --note-bg: #3D3518; --note-fg: #F7EBBE; --note-border: rgba(247, 214, 104, 0.18); --note-accent: #E2BE48; }
html.dark [data-color="orange"]  { --note-bg: #432B1D; --note-fg: #F7DEC9; --note-border: rgba(244, 155, 98, 0.18); --note-accent: #E08249; }
html.dark [data-color="green"]   { --note-bg: #1E3524; --note-fg: #D7F0D9; --note-border: rgba(114, 206, 132, 0.18); --note-accent: #5CB86E; }
html.dark [data-color="blue"]    { --note-bg: #1D2E42; --note-fg: #D8E8FC; --note-border: rgba(112, 174, 245, 0.18); --note-accent: #5A9CE6; }
html.dark [data-color="purple"]  { --note-bg: #2F2342; --note-fg: #E9DFFA; --note-border: rgba(176, 138, 242, 0.18); --note-accent: #9E77E0; }
html.dark [data-color="pink"]    { --note-bg: #402330; --note-fg: #F8DCE6; --note-border: rgba(235, 130, 170, 0.18); --note-accent: #DF6B98; }
html.dark [data-color="gray"]    { --note-bg: #2A2D33; --note-fg: #E7E9EE; --note-border: rgba(255, 255, 255, 0.10); --note-accent: #8C92A0; }

/* ---------- note cards ---------- */
.note {
  position: relative;
  break-inside: avoid;
  margin: 0 0 var(--pi-gap);
  background: var(--note-bg, var(--orca-card));
  color: var(--note-fg, var(--orca-foreground));
  border: 1px solid var(--note-border, var(--orca-border));
  border-radius: var(--pi-radius);
  padding: 11px 12px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), var(--pi-shadow-sm);
  cursor: pointer;
  transition: box-shadow 0.15s ease, transform 0.15s ease, border-color 0.15s ease;
}
html.dark .note {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), var(--pi-shadow-sm);
}
.note:hover {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), var(--pi-shadow-md);
  transform: translateY(-1px);
}
html.dark .note:hover {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), var(--pi-shadow-md);
}
.note:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.note.dragging { opacity: 0.48; transform: scale(0.98); }
.note.drop-before { box-shadow: 0 -3px 0 0 var(--orca-primary), var(--pi-shadow-sm); }
.note.drop-after { box-shadow: 0 3px 0 0 var(--orca-primary), var(--pi-shadow-sm); }

.note-title {
  font-weight: 650; font-size: 13.5px; line-height: 1.35; letter-spacing: -0.01em;
  margin: 0 24px 4px 0; white-space: pre-wrap; word-break: break-word;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.note-body {
  white-space: pre-wrap; word-break: break-word; margin: 0;
  font-size: 12.8px; line-height: 1.48; opacity: 0.9;
  display: -webkit-box; -webkit-line-clamp: 6; -webkit-box-orient: vertical; overflow: hidden;
}
.note-body.no-title { padding-right: 24px; }
.note-body:empty { display: none; }
.note-body a, .pi-dlg-body a { color: inherit; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }

.note-pin {
  position: absolute; top: 7px; right: 7px;
  border: 0; background: transparent; color: var(--note-fg, var(--orca-muted-foreground));
  width: 24px; height: 24px; border-radius: 6px; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  opacity: 0; transition: opacity 0.12s ease, background 0.12s ease;
}
.note-pin.pinned { opacity: 0.9; }
.note:hover .note-pin, .note:focus-within .note-pin { opacity: 0; pointer-events: none; }
.note-pin:hover { background: rgba(127, 127, 127, 0.18); opacity: 1 !important; }
.note-pin:focus-visible { outline: 2px solid var(--orca-ring); opacity: 1 !important; pointer-events: auto; }
.note-pin.pinned, .note-pin.pinned[aria-pressed="true"] {
  background: rgba(0, 0, 0, 0.08);
  color: var(--note-fg, var(--orca-foreground));
}
html.dark .note-pin.pinned, html.dark .note-pin.pinned[aria-pressed="true"] {
  background: rgba(255, 255, 255, 0.12);
  color: var(--note-fg, var(--orca-foreground));
}

.note-chip-row { margin-top: 9px; display: flex; gap: 5px; flex-wrap: wrap; }
.note-chip-row .pi-chip {
  background: rgba(0, 0, 0, 0.07);
  color: var(--note-fg, var(--orca-muted-foreground));
  opacity: 0.9;
}
html.dark .note-chip-row .pi-chip {
  background: rgba(255, 255, 255, 0.09);
  color: var(--note-fg, var(--orca-muted-foreground));
}
.note-chip-row .pi-chip.unavailable { color: #d9383e; background: rgba(229, 72, 77, 0.12); }
html.dark .note-chip-row .pi-chip.unavailable { color: #ff8a8e; background: rgba(229, 72, 77, 0.18); }

.note-actions {
  position: absolute; top: 6px; right: 6px; z-index: 2;
  display: inline-flex; align-items: center; gap: 1px;
  padding: 2px; border-radius: 8px;
  background: color-mix(in srgb, var(--note-bg, var(--orca-card)) 90%, var(--orca-background));
  backdrop-filter: blur(8px);
  border: 1px solid var(--note-border, var(--orca-border));
  box-shadow: var(--pi-shadow-md);
  opacity: 0; pointer-events: none; transform: translateY(-2px);
  transition: opacity 0.14s ease, transform 0.14s ease;
}
.note:hover .note-actions, .note:focus-within .note-actions {
  opacity: 1; pointer-events: auto; transform: translateY(0);
}
@media (hover: none) {
  .note-actions { opacity: 1; pointer-events: auto; transform: none; }
}
.note-actions .pi-iconbtn {
  width: 24px; height: 24px; border-radius: 6px;
  color: var(--note-fg, var(--orca-muted-foreground)); opacity: 0.8;
}
.note-actions .pi-iconbtn:hover {
  background: rgba(127, 127, 127, 0.22); opacity: 1;
  color: var(--note-fg, var(--orca-foreground));
}
.note-actions .pi-iconbtn.danger:hover { color: #e5484d; }
.note-actions .pi-iconbtn.pinned, .note-actions .pi-iconbtn.pinned[aria-pressed="true"] {
  background: rgba(0, 0, 0, 0.10); color: var(--note-fg, var(--orca-foreground)); opacity: 1;
}
html.dark .note-actions .pi-iconbtn.pinned, html.dark .note-actions .pi-iconbtn.pinned[aria-pressed="true"] {
  background: rgba(255, 255, 255, 0.14); color: var(--note-fg, var(--orca-foreground)); opacity: 1;
}
.note-actions-sep {
  width: 1px; height: 14px; background: currentColor; opacity: 0.16; margin: 0 2px;
}

/* ---------- list layout ---------- */
.pi-list { display: flex; flex-direction: column; gap: 7px; }
.pi-list .note {
  display: flex; flex-direction: column; gap: 4px;
  margin: 0; padding: 10px 12px 10px 14px;
  border-radius: 10px; cursor: pointer;
  overflow: hidden;
}
.pi-list .note:not([data-color="default"])::before {
  content: "";
  position: absolute; left: 0; top: 0; bottom: 0; width: 3.5px;
  background: var(--note-accent);
  opacity: 0.85;
}
.pi-list .note-list-top {
  display: flex; align-items: center; gap: 7px; min-width: 0;
}
.pi-list .note-pin {
  position: static; flex: none; width: 22px; height: 22px; margin-left: -3px;
  opacity: 0.4; pointer-events: auto;
}
.pi-list .note:hover .note-pin, .pi-list .note:focus-within .note-pin { opacity: 0.75; pointer-events: auto; }
.pi-list .note-pin.pinned { opacity: 1; }
.pi-list .note-title {
  margin: 0; flex: 1; min-width: 0; display: block;
  font-size: 13px; font-weight: 600;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.pi-list .note-actions {
  position: static; padding: 0; border: 0; background: transparent; box-shadow: none; backdrop-filter: none;
  margin: 0 -4px 0 auto; opacity: 0; flex: none; transform: none; pointer-events: auto;
}
.pi-list .note:hover .note-actions, .pi-list .note:focus-within .note-actions { opacity: 1; }
.pi-list .note-list-sub {
  display: flex; align-items: center; gap: 8px; min-width: 0;
  padding-left: 26px; flex-wrap: wrap;
}
.pi-list .note-body {
  flex: 1 1 140px; min-width: 0; padding-right: 0; display: block;
  font-size: 12px; opacity: 0.76;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.pi-list .note-chip-row { margin-top: 0; flex: none; }

/* ---------- popovers ---------- */
.pi-pop {
  position: fixed; z-index: 60; min-width: 184px;
  background: var(--orca-popover); color: var(--orca-popover-foreground);
  border: 1px solid var(--orca-border); border-radius: 11px;
  box-shadow: var(--pi-shadow-lg); padding: 5px;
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

.pi-swatches { display: flex; flex-wrap: wrap; gap: 7px; padding: 6px; max-width: 212px; }
.pi-swatch {
  width: 24px; height: 24px; border-radius: 50%; cursor: pointer; padding: 0;
  border: 2px solid rgba(127, 127, 127, 0.3);
  background: var(--note-bg, var(--orca-card));
  display: inline-flex; align-items: center; justify-content: center; color: transparent;
  transition: transform 0.1s ease, border-color 0.1s ease;
}
.pi-swatch:hover { transform: scale(1.12); }
.pi-swatch:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }
.pi-swatch[aria-checked="true"] { color: rgba(0, 0, 0, 0.72); border-color: var(--orca-ring); }
html.dark .pi-swatch[aria-checked="true"] { color: rgba(255, 255, 255, 0.88); }
.pi-swatch.default, .pi-composer-dot.default { background: var(--orca-card); }
.pi-composer-dot { background: var(--note-bg, var(--orca-card)); }

/* ---------- dialogs ---------- */
.pi-dlg {
  border: 1px solid var(--orca-border); border-radius: 14px;
  background: var(--orca-popover); color: var(--orca-popover-foreground);
  padding: 0; width: min(520px, calc(100vw - 24px)); max-height: calc(100vh - 32px);
  box-shadow: var(--pi-shadow-lg);
  overflow: hidden;
}
.pi-dlg::backdrop { background: rgba(0, 0, 0, 0.45); backdrop-filter: blur(2px); }
.pi-dlg-inner { display: flex; flex-direction: column; max-height: calc(100vh - 32px); }
.pi-dlg-accent { height: 3px; width: 100%; background: var(--note-accent, transparent); flex: none; }
.pi-dlg-head {
  display: flex; align-items: center; gap: 8px;
  padding: 12px 14px 11px; border-bottom: 1px solid var(--orca-border);
  flex: none;
}
.pi-dlg-head h2 {
  display: inline-flex; align-items: center; gap: 7px;
  font-size: 13.5px; font-weight: 650; letter-spacing: -0.01em; margin: 0; flex: 1;
}
.pi-dlg-body { padding: 14px; overflow-y: auto; min-height: 0; }
.pi-dlg-foot {
  display: flex; align-items: center; gap: 6px;
  padding: 10px 14px; border-top: 1px solid var(--orca-border);
  flex-wrap: wrap; flex: none;
  background: color-mix(in srgb, var(--orca-muted) 35%, var(--orca-popover));
}
.pi-dlg-foot .spacer { flex: 1; }
.pi-dlg textarea.pi-body {
  background: var(--orca-background); border: 1px solid var(--orca-border);
  border-radius: 9px; padding: 9px 11px; min-height: 112px; max-height: 36vh;
  color: var(--orca-foreground);
}
.pi-dlg input.pi-title {
  background: var(--orca-background); border: 1px solid var(--orca-border);
  border-radius: 9px; padding: 8px 11px; color: var(--orca-foreground);
}
.pi-field { margin-bottom: 12px; }
.pi-field:last-child { margin-bottom: 0; }
.pi-field > label:not(.pi-toggle-row), .pi-field-label {
  display: block; font-size: 11px; font-weight: 650; letter-spacing: 0.03em;
  text-transform: uppercase; color: var(--orca-muted-foreground); margin-bottom: 5px;
}
.pi-field-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 10px; margin-bottom: 10px;
}
.pi-field-grid .pi-field { margin-bottom: 0; }

.pi-field select, .pi-field input[type="text"] {
  width: 100%; font: inherit; font-size: 12.5px; color: var(--orca-foreground);
  background-color: var(--orca-background); border: 1px solid var(--orca-input, var(--orca-border));
  border-radius: 8px; padding: 7px 10px;
  transition: border-color 0.12s ease, box-shadow 0.12s ease;
}
.pi-field select {
  appearance: none; -webkit-appearance: none;
  padding-right: 30px;
  background-image: var(--pi-select-arrow);
  background-repeat: no-repeat;
  background-position: right 9px center;
  background-size: 14px 14px;
  cursor: pointer;
}
.pi-field select:disabled { opacity: 0.5; cursor: default; }
.pi-field select:focus-visible, .pi-field input:focus-visible, .pi-dlg textarea:focus-visible, .pi-dlg input.pi-title:focus-visible {
  outline: none;
  border-color: var(--orca-ring);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--orca-ring) 22%, transparent);
}

/* Custom toggle row for "Create a new worktree" */
.pi-toggle-row {
  display: flex; align-items: center; gap: 9px;
  padding: 8px 10px; border-radius: 9px;
  background: color-mix(in srgb, var(--orca-muted) 65%, transparent);
  border: 1px solid var(--orca-border);
  cursor: pointer; user-select: none;
  font-size: 12.5px; color: var(--orca-foreground); font-weight: 450;
  transition: border-color 0.12s ease, background 0.12s ease;
}
.pi-toggle-row:hover { border-color: color-mix(in srgb, var(--orca-foreground) 25%, var(--orca-border)); }
.pi-toggle-row input[type="checkbox"] {
  appearance: none; -webkit-appearance: none;
  width: 16px; height: 16px; border-radius: 5px; margin: 0; flex: none;
  border: 1.5px solid var(--orca-muted-foreground);
  background: var(--orca-background);
  display: inline-grid; place-content: center; cursor: pointer;
  transition: background 0.12s ease, border-color 0.12s ease;
}
.pi-toggle-row input[type="checkbox"]:checked {
  background: var(--orca-primary); border-color: var(--orca-primary);
}
.pi-toggle-row input[type="checkbox"]:checked::after {
  content: ""; width: 8px; height: 5px;
  border-left: 2px solid var(--orca-primary-foreground);
  border-bottom: 2px solid var(--orca-primary-foreground);
  transform: rotate(-45deg) translate(0.5px, -0.5px);
}
.pi-toggle-row input[type="checkbox"]:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 2px; }

/* Note preview inside Send dialog */
.pi-note-preview {
  position: relative; overflow: hidden;
  background: var(--note-bg, var(--orca-muted));
  color: var(--note-fg, var(--orca-foreground));
  border: 1px solid var(--note-border, var(--orca-border));
  border-radius: 10px; padding: 9px 12px 9px 14px; margin-bottom: 14px;
  font-size: 12.5px; line-height: 1.45; white-space: pre-wrap; word-break: break-word;
  max-height: 92px; overflow-y: auto;
}
.pi-note-preview::before {
  content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3.5px;
  background: var(--note-accent, var(--orca-muted-foreground));
}
.pi-note-preview-title { font-weight: 650; margin-bottom: 2px; }
.pi-note-preview-body { opacity: 0.88; }

/* Segmented mode bar inside Send dialog */
.pi-mode-tabs {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px;
  background: var(--orca-muted); border-radius: 9px; padding: 3px;
  margin-bottom: 8px;
}
.pi-mode-tab {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  border: 0; background: transparent; color: var(--orca-muted-foreground);
  font: inherit; font-size: 12px; font-weight: 500;
  padding: 6px 8px; border-radius: 7px; cursor: pointer; white-space: nowrap;
  transition: background 0.12s ease, color 0.12s ease, box-shadow 0.12s ease;
}
.pi-mode-tab:hover { color: var(--orca-foreground); }
.pi-mode-tab.selected {
  background: var(--orca-background); color: var(--orca-foreground); font-weight: 600;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.16);
}
.pi-mode-tab:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }

.pi-mode-panel {
  display: flex; flex-direction: column; gap: 5px;
  background: color-mix(in srgb, var(--orca-muted) 42%, transparent);
  border: 1px solid var(--orca-border);
  border-radius: 10px; padding: 7px;
}
.pi-mode-empty {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 4px 4px; font-size: 12px; color: var(--orca-muted-foreground);
}

/* Effort / thinking selector (matches Orca's model picker footer) */
.pi-launch-row { display: flex; gap: 8px; flex-wrap: wrap; }
.pi-launch-row > * { flex: 1; min-width: 140px; }
.pi-effort-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding-top: 6px; margin-top: 2px;
  border-top: 1px solid color-mix(in srgb, var(--orca-border) 75%, transparent);
  flex-wrap: wrap;
}
.pi-effort-label { font-size: 11.5px; font-weight: 500; color: var(--orca-muted-foreground); }
.pi-effort-pills { display: inline-flex; align-items: center; gap: 3px; flex-wrap: wrap; }
.pi-effort-pill {
  border: 1px solid transparent; background: transparent;
  color: var(--orca-muted-foreground); font: inherit; font-size: 11.5px; font-weight: 500;
  padding: 3px 8px; border-radius: 7px; cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}
.pi-effort-pill:hover { color: var(--orca-foreground); background: var(--orca-accent); }
.pi-effort-pill.selected {
  background: var(--orca-accent); color: var(--orca-foreground);
  border-color: color-mix(in srgb, var(--orca-ring) 45%, var(--orca-border));
  font-weight: 600;
}
.pi-effort-pill:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: 1px; }

/* Edit dialog metadata row */
.pi-meta-box {
  display: flex; flex-direction: column;
  margin-top: 12px; padding: 2px 12px; border-radius: 10px;
  background: color-mix(in srgb, var(--orca-muted) 45%, transparent);
  border: 1px solid var(--orca-border);
}
.pi-meta-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 9px 0; flex-wrap: wrap;
}
.pi-meta-row + .pi-meta-row { border-top: 1px solid var(--orca-border); }
.pi-meta-row .note-chip-row { margin-top: 0; }
.pi-meta-row .pi-swatches { padding: 0; max-width: none; gap: 6px; }
.pi-meta-row .pi-swatch { width: 22px; height: 22px; }
.pi-meta-label { font-size: 11.5px; font-weight: 600; color: var(--orca-muted-foreground); flex: none; }

.pi-radio-row {
  display: flex; align-items: center; gap: 9px; padding: 8px 10px; border-radius: 8px;
  cursor: pointer; border: 1px solid transparent;
  background: color-mix(in srgb, var(--orca-background) 55%, transparent);
  transition: background 0.12s ease, border-color 0.12s ease;
}
.pi-radio-row:hover { background: var(--orca-accent); }
.pi-radio-row.selected {
  border-color: var(--orca-ring);
  background: color-mix(in srgb, var(--orca-accent) 85%, transparent);
}
.pi-radio-row.disabled { opacity: 0.5; cursor: default; }
.pi-radio-dot {
  width: 14px; height: 14px; border-radius: 50%; flex: none;
  border: 1.5px solid var(--orca-muted-foreground);
  display: inline-grid; place-content: center;
  transition: border-color 0.12s ease;
}
.pi-radio-row.selected .pi-radio-dot { border-color: var(--orca-ring); }
.pi-radio-row.selected .pi-radio-dot::after {
  content: ""; width: 7px; height: 7px; border-radius: 50%;
  background: var(--orca-ring);
}
.pi-radio-row .pi-radio-main { flex: 1; min-width: 0; }
.pi-radio-row .pi-radio-title { font-weight: 550; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pi-radio-row .pi-radio-sub { font-size: 11px; color: var(--orca-muted-foreground); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.pi-badge { font-size: 10.5px; font-weight: 600; border-radius: 999px; padding: 2px 8px; background: var(--orca-muted); color: var(--orca-muted-foreground); flex: none; }
.pi-badge.working { background: rgba(70, 130, 230, 0.18); color: #4a7fd4; }
html.dark .pi-badge.working { color: #8ab4f8; }
.pi-badge.blocked, .pi-badge.danger { background: rgba(229, 72, 77, 0.15); color: #d33d42; }
html.dark .pi-badge.blocked, html.dark .pi-badge.danger { color: #ff8589; }
.pi-badge.ok { background: rgba(60, 160, 90, 0.15); color: #2e7d4f; }
html.dark .pi-badge.ok { color: #6fce93; }

.pi-empty { text-align: center; color: var(--orca-muted-foreground); padding: 44px 18px; }
.pi-empty-icon {
  display: inline-flex; align-items: center; justify-content: center;
  width: 48px; height: 48px; border-radius: 14px;
  background: var(--orca-muted); color: var(--orca-muted-foreground);
  margin-bottom: 10px;
}
.pi-empty p { margin: 0; font-size: 13px; font-weight: 550; color: var(--orca-foreground); }
.pi-empty .pi-empty-desc { margin-top: 4px; font-size: 12px; font-weight: 400; color: var(--orca-muted-foreground); }
.pi-error-text { color: var(--orca-destructive); font-size: 12px; margin: 8px 0 0; white-space: pre-wrap; }
.pi-hint { color: var(--orca-muted-foreground); font-size: 11.5px; margin: 4px 0 0; line-height: 1.45; }

/* ---------- toast ---------- */
.pi-toast-zone { position: fixed; left: 12px; right: 12px; bottom: 14px; z-index: 80; display: flex; flex-direction: column; gap: 6px; align-items: center; pointer-events: none; }
.pi-toast {
  pointer-events: auto;
  display: flex; align-items: center; gap: 10px;
  background: var(--orca-foreground); color: var(--orca-background);
  border-radius: 10px; padding: 8px 13px; font-size: 12.5px; font-weight: 500;
  box-shadow: var(--pi-shadow-lg); max-width: 100%;
}
.pi-toast button { border: 0; background: none; color: inherit; font: inherit; font-weight: 650; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; padding: 0; }
.pi-toast.error { background: var(--orca-destructive); color: var(--orca-destructive-foreground); }

/* ---------- storage status ---------- */
.pi-storage-warn { color: var(--orca-destructive); }

/* ---------- misc ---------- */
.pi-scroll::-webkit-scrollbar, .pi-dlg-body::-webkit-scrollbar { width: 9px; }
.pi-scroll::-webkit-scrollbar-thumb, .pi-dlg-body::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--orca-muted-foreground) 30%, transparent);
  border-radius: 999px; border: 2px solid transparent; background-clip: content-box;
}
.pi-kbd { font-family: var(--orca-font-mono, monospace); font-size: 11px; background: var(--orca-muted); border-radius: 4px; padding: 0 4px; }
@media (prefers-reduced-motion: reduce) {
  * { transition: none !important; animation: none !important; }
}
`
