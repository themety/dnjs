import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/drives/contract';
import type {} from 'dnjs-app/plugins/filesystems/contract';
import type {} from 'dnjs-app/plugins/input/contract';
import type {} from 'dnjs-app/plugins/panels/contract';
import type {} from 'dnjs-app/plugins/ui/contract';
import { registerCommands } from './commands/index.ts';
import { registerKeys } from './contributions/keys.ts';
import { createDrives } from './drives.ts';
import { createDriveLine } from './views/drive-line.view.ts';

export const drives: Plugin = {
  id: 'drives',
  activate(app) {
    const { filesystems, input, panels, ui } = app;
    const list = createDrives(filesystems, ui);
    app.events.on('panels.shown', ({ panel, location }) => list.remember(panel, location));
    // Not waited for by the panels: a drive may be slow to answer.
    app.events.on('panels.refreshing', async () => {
      await list.update();
    });
    panels.addFooter((panel) => createDriveLine(panel, list, ui.theme));
    registerKeys(input);
    registerCommands(app.commands, { sides: panels.sides, choose: list.choose });
  },
};
