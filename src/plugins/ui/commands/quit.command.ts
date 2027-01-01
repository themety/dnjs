import type { App } from 'dnjs-app/app';
import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import { TOO_SMALL } from '../views/too-small.view.ts';

export const quitCommand: CommandDefinition<Pick<App, 'exit'>> = {
  id: 'app.quit',
  contexts: ['global', TOO_SMALL],
  keys: ['f10', 'alt+x'],
  label: 'Quit',
  run: (app) => app.exit(),
};
