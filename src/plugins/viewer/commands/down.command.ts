import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';

export const downCommand: CommandDefinition<Viewer> = {
  id: 'viewer.down',
  contexts: ['viewer'],
  keys: ['down'],
  run: (viewer) => viewer.move(1),
};
