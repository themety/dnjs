import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { DriveTarget } from './utils/drive-target.ts';

export const chooseLeftCommand: CommandDefinition<DriveTarget> = {
  id: 'drives.chooseLeft',
  contexts: ['panel'],
  keys: ['alt+f1'],
  run: ({ sides, choose }) => choose(sides[0]),
};
