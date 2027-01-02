import type { CommandDefinition } from 'dnjs-app/app';
import { transferSelection } from './utils/transfer-selection.ts';
import type { Services } from './utils/services.ts';

export const copyCommand: CommandDefinition<Services> = {
  id: 'file.copy',
  run: (services) => transferSelection(services, 'copy'),
};
