import type { CommandDefinition } from 'dnjs-app/app';
import type { Viewer } from '../viewer.ts';

export const upCommand: CommandDefinition<Viewer> = {
  id: 'viewer.up',
  run: (viewer) => viewer.move(-1),
};
