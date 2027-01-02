import type { CommandDefinition } from 'dnjs-app/app';
import type { DriveTarget } from './utils/drive-target.ts';

export const chooseRightCommand: CommandDefinition<DriveTarget> = {
  id: 'drives.chooseRight',
  run: ({ sides, choose }) => choose(sides[1]),
};
