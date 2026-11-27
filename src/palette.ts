// Semantic note colors resolved per theme. Values are starting points refined against
// Orca's light/dark surfaces; the default color uses the host card surface via CSS vars.
import type { NoteColorId } from './types'

export interface NotePaletteEntry {
  id: NoteColorId
  label: string
  light: string
  dark: string
}

export const PALETTE: readonly NotePaletteEntry[] = [
  { id: 'default', label: 'Default', light: 'var(--orca-card)', dark: 'var(--orca-card)' },
  { id: 'yellow', label: 'Yellow', light: '#FFF0AE', dark: '#63551F' },
  { id: 'orange', label: 'Orange', light: '#FADAC4', dark: '#67432D' },
  { id: 'green', label: 'Green', light: '#DDF1D8', dark: '#304B32' },
  { id: 'blue', label: 'Blue', light: '#D8E9FC', dark: '#2D435C' },
  { id: 'purple', label: 'Purple', light: '#E8DEF8', dark: '#48365D' },
  { id: 'pink', label: 'Pink', light: '#F6DCE5', dark: '#603747' },
  { id: 'gray', label: 'Gray', light: '#E7E8EB', dark: '#42454C' }
]

export function paletteEntry(id: NoteColorId): NotePaletteEntry {
  return PALETTE.find((entry) => entry.id === id) ?? PALETTE[0]
}
