import type { CommandDefinition } from 'dnjs-app/app';
import type { Viewer } from '../viewer.ts';

export const pageUpCommand: CommandDefinition<Viewer> = {
  id: 'viewer.pageUp',
  run: (viewer) => viewer.page(-1),
};
