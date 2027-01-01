import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { DriveTarget } from './utils/drive-target.ts';

export const chooseRightCommand: CommandDefinition<DriveTarget> = {
  id: 'drives.chooseRight',
  contexts: ['panel'],
  keys: ['alt+f2'],
  run: ({ sides, choose }) => choose(sides[1]),
};
