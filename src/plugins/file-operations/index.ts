import type { Plugin } from 'dnjs/app';
import type {} from 'dnjs/plugins/file-operations/contract';
import type {} from 'dnjs/plugins/filesystems/contract';
import type {} from 'dnjs/plugins/input/contract';
import type {} from 'dnjs/plugins/panels/contract';
import type {} from 'dnjs/plugins/ui/contract';
import { registerCommands } from './commands/index.ts';

/** Set by the activation, for the way out. */
let stop: (() => void) | undefined;

export const fileOperations: Plugin = {
  id: 'file-operations',
  activate(app) {
    const { filesystems, input, panels, ui } = app;
    const quitting = new AbortController();
    stop = () => quitting.abort();
    registerCommands(input, {
      filesystems,
      panels,
      quitting: quitting.signal,
      ui,
    });
  },
  // What is being copied is finished by its filesystem; nothing further is begun.
  deactivate: () => stop?.(),
};
