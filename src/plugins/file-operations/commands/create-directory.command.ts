import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Services } from './utils/services.ts';

export const createDirectoryCommand: CommandDefinition<Services> = {
  id: 'file.createDirectory',
  contexts: ['panel'],
  keys: ['f7'],
  label: 'MkDir',
  run: createDirectory,
};

/** The name may be a path, relative to the directory of the active panel unless absolute. */
async function createDirectory({ filesystems, panels, ui }: Services): Promise<void> {
  const parent = panels.activeLocation;
  const title = 'Create directory';
  const name = await ui.prompt({ title, text: 'Directory name:' });
  if (!name) {
    return;
  }
  try {
    const directory = filesystems.resolve(parent, name);
    await filesystems.createDirectory(directory);
    await panels.refresh();
    panels.focus(directory);
  } catch (error) {
    await ui.message({ title, text: `${name}\n${filesystems.describe(error)}` });
    await panels.refresh();
  }
}
