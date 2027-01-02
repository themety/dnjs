import type { App, CommandDefinition } from 'dnjs-app/app';

export const quitCommand: CommandDefinition<Pick<App, 'exit'>> = {
  id: 'app.quit',
  run: (app) => app.exit(),
};
