import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';

export const startCommand: CommandDefinition<Viewer> = {
  id: 'viewer.start',
  contexts: ['viewer'],
  keys: ['home'],
  run: (viewer) => viewer.toStart(),
};
