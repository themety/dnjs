import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/filesystems/contract';
import type {} from 'dnjs-app/plugins/highlighting/contract';
import type {} from 'dnjs-app/plugins/input/contract';
import type {} from 'dnjs-app/plugins/panels/contract';
import type {} from 'dnjs-app/plugins/ui/contract';
import type {} from 'dnjs-app/plugins/viewer/contract';
import { registerCommands } from './commands/index.ts';
import { createViewer } from './viewer.ts';

export const viewer: Plugin = {
  id: 'viewer',
  activate(app) {
    const { filesystems, highlighting, input, panels, ui } = app;
    registerCommands(
      input,
      createViewer({
        filesystems,
        highlighting,
        input,
        panels,
        ui,
      }),
    );
  },
};
