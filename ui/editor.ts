// Expanded board entry: Orca opens a `.postit` file in this custom editor in the main editor
// area. The board renders the global notes collection through the worker; the file itself is
// just the vehicle for the editor tab, so its content is only read once to satisfy the host.
import { start } from './app'
import { orca } from './frame'

// The editor host waits for the editor to ask for its document; the board does not edit it.
void orca.document?.get().catch(() => {})

start('board')
