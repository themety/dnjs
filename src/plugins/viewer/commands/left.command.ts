import type { CommandDefinition } from 'dnjs-app/app';
import type { Viewer } from '../viewer.ts';

export const leftCommand: CommandDefinition<Viewer> = {
  id: 'viewer.left',
  run: (viewer) => viewer.pan(-1),
};
