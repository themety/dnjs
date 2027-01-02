import type { CommandDefinition } from 'dnjs-app/app';
import type { Viewer } from '../viewer.ts';

export const closeCommand: CommandDefinition<Viewer> = {
  id: 'viewer.close',
  run: (viewer) => viewer.close(),
};
