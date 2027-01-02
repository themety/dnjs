import type { CommandDefinition } from 'dnjs-app/app';
import type { Viewer } from '../viewer.ts';

export const downCommand: CommandDefinition<Viewer> = {
  id: 'viewer.down',
  run: (viewer) => viewer.move(1),
};
