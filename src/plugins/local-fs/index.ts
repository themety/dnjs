import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/filesystems/contract';
import { createLocalFileSystem } from './filesystem.ts';

/** Set by the activation, for the way out. */
let close: (() => Promise<void>) | undefined;

export const localFs: Plugin = {
  id: 'local-fs',
  activate(app) {
    const local = createLocalFileSystem();
    close = local.close;
    app.filesystems.register(local);
  },
  deactivate: () => close?.(),
};
