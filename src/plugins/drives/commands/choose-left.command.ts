import type { CommandDefinition } from 'dnjs-app/app';
import type { DriveTarget } from './utils/drive-target.ts';

export const chooseLeftCommand: CommandDefinition<DriveTarget> = {
  id: 'drives.chooseLeft',
  run: ({ sides, choose }) => choose(sides[0]),
};
