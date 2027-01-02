import type { CommandDefinition } from 'dnjs-app/app';
import type { Viewer } from '../viewer.ts';

export const openCommand: CommandDefinition<Viewer> = {
  id: 'viewer.open',
  run: (viewer) => viewer.open(),
};
