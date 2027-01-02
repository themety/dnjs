import type { CommandDefinition } from 'dnjs-app/app';
import type { Viewer } from '../viewer.ts';

export const startCommand: CommandDefinition<Viewer> = {
  id: 'viewer.start',
  run: (viewer) => viewer.toStart(),
};
