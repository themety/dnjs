import { createPiBackend } from './backend.ts';
import { createTerminalPlugin } from './plugin.ts';

export const piTerminal = createTerminalPlugin('pi-terminal', createPiBackend);
