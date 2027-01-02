import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/console/contract';
import type {} from 'dnjs-app/plugins/filesystems/contract';
import type {} from 'dnjs-app/plugins/input/contract';
import type {} from 'dnjs-app/plugins/panels/contract';
import type {} from 'dnjs-app/plugins/ui/contract';
import { createCommandLine } from './command-line.ts';
import { registerCommands } from './commands/index.ts';
import { registerKeys } from './contributions/keys.ts';
import { type RunCommand, runShell } from './shell.ts';

/** `run` executes a command line on the terminal; tests give one that runs nothing. */
export function createConsole(run: RunCommand): Plugin {
  const quitting = new AbortController();
  return {
    id: 'console',
    // A command must not be left writing into the console of a shell that has the terminal again.
    deactivate: () => quitting.abort(),
    activate(app) {
      const { commands, filesystems, input, panels, ui } = app;
      const commandLine = createCommandLine(
        {
          commands,
          filesystems,
          panels,
          ui,
        },
        (command, directory) => run(command, directory, quitting.signal),
      );
      ui.add(commandLine.view);
      // Above the panels: what the line takes, they do not get.
      input.focus(['commandLine', 'panel', 'global']);
      input.on('commandLine', 'key', (event) => commandLine.key(event));
      input.on('commandLine', 'text', ({ text }) => {
        commandLine.type(text);
        return true;
      });
      registerKeys(input);
      registerCommands(app.commands, commandLine);
    },
  };
}

export const commandConsole = createConsole(runShell);
