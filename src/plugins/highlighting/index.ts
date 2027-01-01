import type { Plugin } from 'dnjs-app/app';
import type { HighlightedText } from 'dnjs-app/plugins/highlighting/contract';
import { languageOf } from './languages.ts';
import { createHighlightedText } from './text.ts';

/** The texts being read, to stop them on the way out. */
const open = new Set<HighlightedText>();

export const highlighting: Plugin = {
  id: 'highlighting',
  activate(app) {
    const failed = (cause: unknown) => app.events.emit('app.error', new Error('cannot highlight', { cause }));
    app.provide('highlighting', {
      knows: (name) => languageOf(name) !== undefined,
      open(name, lines, changed) {
        const load = languageOf(name);
        if (!load) {
          return undefined;
        }
        const text = createHighlightedText(lines, load, changed, failed);
        const kept: HighlightedText = {
          tokens: (slices) => text.tokens(slices),
          replace: (at, removed, inserted) => text.replace(at, removed, inserted),
          close() {
            text.close();
            open.delete(kept);
          },
        };
        open.add(kept);
        return kept;
      },
    });
  },
  deactivate() {
    for (const text of open) {
      text.close();
    }
  },
};
