import type { CommandDefinition } from 'dnjs-app/app';
import type { Viewer } from '../viewer.ts';

export const endCommand: CommandDefinition<Viewer> = {
  id: 'viewer.end',
  run: (viewer) => viewer.toEnd(),
};
