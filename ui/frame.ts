// Typed access to the frame shell's window.orca in html panels and custom editors.
import type { OrcaFrameApi } from 'orca/frame'
import '../src/protocol'

export const orca = (window as unknown as { orca: OrcaFrameApi }).orca
