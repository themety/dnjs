import type { CommandDefinition } from 'dnjs-app/app';
import type { Viewer } from '../viewer.ts';

export const pageDownCommand: CommandDefinition<Viewer> = {
  id: 'viewer.pageDown',
  run: (viewer) => viewer.page(1),
};
