import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import { transferSelection } from './utils/transfer-selection.ts';
import type { Services } from './utils/services.ts';

export const moveCommand: CommandDefinition<Services> = {
  id: 'file.move',
  contexts: ['panel'],
  keys: ['f6'],
  label: 'RenMov',
  run: (services) => transferSelection(services, 'move'),
};
