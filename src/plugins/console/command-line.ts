// What the command line does: its keys, running what it holds, and going to the console and back.
import type { App } from 'dnjs-app/app';
import type { InputOf } from 'dnjs-app/plugins/input/contract';
import type { LineEditor, View } from 'dnjs-app/plugins/ui/contract';
import { cdTarget } from './cd.ts';
import { createHistory } from './history.ts';
import type { RunCommand } from './shell.ts';
import { createCommandLineView } from './views/command-line.view.ts';

/** The focus chain over the console: no panel is there. */
const IN_CONSOLE = ['commandLine', 'global'];

export interface CommandLine {
  /** Under the panels and in the console alike. */
  readonly view: View;
  readonly line: LineEditor;
  /** `true` takes the key; with the panels shown, most keys are theirs while the line is empty. */
  key(event: InputOf<'key'>): boolean;
  type(text: string): void;
  run(): Promise<void>;
  toggle(): Promise<void>;
  walk(by: -1 | 1): void;
}

export function createCommandLine(
  { commands, filesystems, panels, ui }: Pick<App, 'commands' | 'filesystems' | 'panels' | 'ui'>,
  execute: (command: string, directory: string) => ReturnType<RunCommand>,
): CommandLine {
  const line = ui.widgets.line();
  const history = createHistory();
  const directory = () => filesystems.display(panels.activeLocation);
  const prompt = () => `${directory()}> `;
  const view = createCommandLineView({
    line,
    prompt,
    theme: ui.theme,
    measure: (text) => ui.measure(text),
  });
  let escaped = false;
  let running = false;

  const edited = () => {
    history.reset();
    ui.invalidate();
  };
  const walk = (by: -1 | 1) => {
    const command = history.walk(by, line.value);
    if (command !== undefined) {
      line.set(command);
      ui.invalidate();
    }
  };

  const changeDirectory = async (target: string) => {
    let reason: string | undefined;
    try {
      reason = await panels.go(filesystems.resolve(panels.activeLocation, target));
    } catch (error) {
      reason = filesystems.describe(error);
    }
    if (reason !== undefined && ui.hidden) {
      ui.print(`cd: ${target}: ${reason}`);
    } else if (reason !== undefined) {
      await ui.message({ title: 'cd', text: `${target}\n${reason}` });
    }
  };

  const run = async () => {
    const command = line.value.trim();
    if (running) {
      return;
    }
    if (!command) {
      // A shell answers an empty line with another prompt.
      ui.print(prompt());
      return;
    }
    running = true;
    try {
      const at = directory();
      const echo = `${prompt()}${command}`;
      history.add(command);
      line.set('');
      // A shell of its own would end, and leave the application as it is.
      if (command === 'exit') {
        void commands.execute('app.quit');
        return;
      }
      const target = cdTarget(command);
      if (target !== undefined) {
        ui.print(echo);
        await changeDirectory(target);
        return;
      }
      const fromPanels = !ui.hidden;
      await ui.hide(view, IN_CONSOLE);
      ui.print(echo);
      const said = await ui.handOver(() => execute(command, at));
      if (said !== undefined) {
        ui.print(said);
      }
      await panels.refresh();
      // Back to where the command was given; its output is in the console.
      if (fromPanels) {
        await ui.show();
      }
    } finally {
      running = false;
      ui.invalidate();
    }
  };

  return {
    view,
    line,
    run,
    walk,
    async toggle() {
      if (ui.hidden) {
        await ui.show();
        // Programs in the console may have changed what the panels list.
        await panels.refresh();
      } else {
        await ui.hide(view, IN_CONSOLE);
      }
    },
    type(text) {
      escaped = false;
      line.insert(text);
      edited();
    },
    key({ key, ctrl, alt, shift }) {
      const again = escaped;
      escaped = false;
      if (ctrl && !alt && key === 'c' && ui.hidden) {
        line.set('');
        edited();
        return true;
      }
      if (ctrl || alt || shift) {
        return false;
      }
      if (key === 'escape') {
        // One Esc keeps the line: a digit after it stands for a function key.
        if (again) {
          line.set('');
          edited();
        }
        escaped = !again;
        return true;
      }
      if (key === 'enter') {
        // An empty line leaves Enter to the panel.
        if (!line.value && !ui.hidden) {
          return false;
        }
        void commands.execute('console.run');
        return true;
      }
      // With nothing to erase, Backspace goes to the parent directory.
      if (key === 'backspace' && !line.value) {
        return false;
      }
      if (key === 'backspace' || key === 'delete') {
        line.press(key);
        edited();
        return true;
      }
      if (key === 'left' || key === 'right' || (ui.hidden && (key === 'home' || key === 'end'))) {
        line.press(key);
        ui.invalidate();
        return true;
      }
      if (ui.hidden && (key === 'up' || key === 'down')) {
        walk(key === 'up' ? -1 : 1);
        return true;
      }
      return false;
    },
  };
}
