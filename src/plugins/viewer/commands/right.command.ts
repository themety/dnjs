import type { CommandDefinition } from 'dnjs-app/app';
import type { Viewer } from '../viewer.ts';

export const rightCommand: CommandDefinition<Viewer> = {
  id: 'viewer.right',
  run: (viewer) => viewer.pan(1),
};
