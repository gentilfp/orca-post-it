// Typed access to the frame shell's window.orca in the html panel.
import type { OrcaFrameApi } from 'orca/frame'
import '../src/protocol'

export const orca = (window as unknown as { orca: OrcaFrameApi }).orca
