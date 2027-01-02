import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/editor/contract';
import type {} from 'dnjs-app/plugins/filesystems/contract';
import type {} from 'dnjs-app/plugins/highlighting/contract';
import type {} from 'dnjs-app/plugins/input/contract';
import type {} from 'dnjs-app/plugins/menu/contract';
import type {} from 'dnjs-app/plugins/panels/contract';
import type {} from 'dnjs-app/plugins/ui/contract';
import { registerCommands } from './commands/index.ts';
import { registerKeys } from './contributions/keys.ts';
import { registerKeyBar } from './contributions/key-bar.ts';
import { registerMenu } from './contributions/menu.ts';
import { createEditor } from './editor.ts';

export const editor: Plugin = {
  id: 'editor',
  activate(app) {
    const { filesystems, highlighting, input, panels, ui } = app;
    const edit = createEditor({
      exit: () => app.exit(),
      filesystems,
      highlighting,
      input,
      panels,
      ui,
    });
    input.on('editor', 'key', (event) => edit.key(event));
    input.on('editor', 'text', ({ text, original }) => {
      edit.type(original ?? text);
      return true;
    });
    // A terminal too small to show the question would quit over the changes.
    input.on('tooSmall', 'key', ({ key, alt }) => edit.modified && alt && key === 'x');
    registerKeys(input);
    registerKeyBar(ui.keyBar);
    registerMenu(app.menu);
    registerCommands(app.commands, edit);
  },
};
