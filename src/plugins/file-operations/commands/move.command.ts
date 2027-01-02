import type { CommandDefinition } from 'dnjs-app/app';
import { transferSelection } from './utils/transfer-selection.ts';
import type { Services } from './utils/services.ts';

export const moveCommand: CommandDefinition<Services> = {
  id: 'file.move',
  run: (services) => transferSelection(services, 'move'),
};
