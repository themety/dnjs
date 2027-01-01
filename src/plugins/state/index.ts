import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/filesystems/contract';
import type {} from 'dnjs-app/plugins/state/contract';
import { readStore, writeStore } from './store.ts';

/** Set by the activation, for the way out. */
let save: (() => Promise<void>) | undefined;

export const state: Plugin = {
  id: 'state',
  async activate(app) {
    const { filesystems } = app;
    let values = new Map<string, unknown>();
    let unreadable: { cause: unknown } | undefined;
    try {
      values = await readStore(filesystems);
    } catch (cause) {
      // The application starts without its state, and the file stays as it is.
      unreadable = { cause };
    }
    let changed = false;
    // Nothing set leaves the file alone.
    save = async () => {
      if (!changed) {
        return;
      }
      if (unreadable) {
        throw new Error('the state is not saved: its file could not be read', unreadable);
      }
      await writeStore(filesystems, values);
    };

    app.provide('state', {
      get: (key) => values.get(key),
      set(key, value) {
        values.set(key, value);
        changed = true;
      },
    });
  },
  deactivate: () => save?.(),
};
