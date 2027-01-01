import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import { transferSelection } from './utils/transfer-selection.ts';
import type { Services } from './utils/services.ts';

export const copyCommand: CommandDefinition<Services> = {
  id: 'file.copy',
  contexts: ['panel'],
  keys: ['f5'],
  label: 'Copy',
  run: (services) => transferSelection(services, 'copy'),
};
