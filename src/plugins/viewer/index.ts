import type { Plugin } from 'dnjs/app';
import type {} from 'dnjs/plugins/filesystems/contract';
import type {} from 'dnjs/plugins/highlighting/contract';
import type {} from 'dnjs/plugins/input/contract';
import type {} from 'dnjs/plugins/panels/contract';
import type {} from 'dnjs/plugins/ui/contract';
import type {} from 'dnjs/plugins/viewer/contract';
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
