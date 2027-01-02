// Modal dialogs as a user works with them: keys, typing and clicks on the in-memory terminal.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { App, Plugin } from 'dnjs-app/app';
import type { DialogItem } from 'dnjs-app/plugins/ui/contract';
import { createKernel } from '../kernel/kernel.ts';
import { input } from '../plugins/input/index.ts';
import { menu } from '../plugins/menu/index.ts';
import { createTerminalPlugin } from '../plugins/pi-terminal/plugin.ts';
import { ui } from '../plugins/ui/index.ts';
import { theme } from '../plugins/ui/theme.ts';
import { createMemoryTerminal } from './memory-terminal.ts';

/** A frame is drawn after the current turn. */
const drawn = () => new Promise((resolve) => setImmediate(resolve));

/** A button from its label to its shadow. */
const face = (label: string) => new RegExp(`${label} *[◄ ] *▄`);

async function started(columns = 60, rows = 12) {
  const terminal = createMemoryTerminal({ columns, rows });
  let app!: App;
  let underneath = 0;
  const probe: Plugin = {
    id: 'probe',
    activate(value) {
      app = value;
      // What a panel would do: nothing of it may act while a dialog is open.
      app.input.focus(['panel', 'global']);
      for (const type of ['key', 'text', 'click', 'wheel'] as const) {
        app.input.on('panel', type, () => {
          underneath++;
          return true;
        });
      }
      app.ui.add({
        area: 'main',
        context: 'panel',
        draw: () => {},
      });
    },
  };
  const host = createKernel(
    [input, menu, createTerminalPlugin('memory-terminal', () => terminal), ui, probe],
    assert.fail,
  );
  await host.start();
  await drawn();
  const screen = () => terminal.screen().join('\n');
  const send = async (name: string, modifiers: { shift?: boolean } = {}) => {
    terminal.send({
      type: 'key',
      key: name,
      ctrl: false,
      alt: false,
      shift: false,
      ...modifiers,
    });
    await drawn();
  };
  const type = async (text: string) => {
    terminal.send({ type: 'text', text });
    await drawn();
  };
  /** Clicks on the first character of `target`, `right` columns further. */
  const clickOn = async (target: string, right = 0) => {
    const lines = terminal.screen();
    const y = lines.findIndex((line) => line.includes(target));
    assert.notEqual(y, -1, `not on the screen: ${target}`);
    terminal.send({
      type: 'click',
      button: 'left',
      clicks: 1,
      x: (lines[y]?.indexOf(target) ?? 0) + right,
      y,
    });
    await drawn();
  };
  /** The style of the first character that `target` matches. */
  const styleOf = (target: RegExp) => {
    const lines = terminal.screen();
    const y = lines.findIndex((line) => target.test(line));
    assert.notEqual(y, -1, `not on the screen: ${target}`);
    return terminal.frame?.cells[y * terminal.size.columns + (lines[y]?.search(target) ?? 0)]?.style;
  };
  return {
    terminal,
    app,
    host,
    screen,
    send,
    type,
    clickOn,
    styleOf,
    underneath: () => underneath,
  };
}

const question = {
  title: 'Delete',
  text: 'Delete notes.txt?',
  buttons: [
    { value: 'delete', label: 'Delete' },
    { value: 'cancel', label: 'Cancel' },
  ],
  initial: 'cancel',
} as const;

describe('dialogs', () => {
  test('a message stays until Enter or Esc, and nothing under it gets input', async () => {
    const { app, host, screen, send, type, underneath, terminal } = await started();
    for (const closing of ['enter', 'escape']) {
      let closed = false;
      const shown = app.ui.message({ title: 'Note', text: 'Done.' }).then(() => (closed = true));
      await drawn();
      // The buttons are at the right, their shadow next to the frame.
      assert.match(screen(), /═ Note ═[\s\S]*Done\.[\s\S]*► OK ◄ ▄ ║[\s\S]*▀{8} ║/);
      await send('f5');
      await type('x');
      terminal.send({
        type: 'click',
        button: 'left',
        clicks: 1,
        x: 0,
        y: 0,
      });
      terminal.send({
        type: 'wheel',
        delta: 1,
        x: 0,
        y: 0,
      });
      assert.deepEqual([closed, underneath()], [false, 0]);
      await send(closing);
      await shown;
      assert.doesNotMatch(screen(), /Done/);
    }
    await send('f5');
    assert.equal(underneath(), 1);
    await host.shutdown();
  });

  test('a choice starts on the initial button, the arrows and Tab move on, Esc chooses nothing', async () => {
    const { app, host, send, styleOf } = await started();
    const ask = async (...keys: string[]) => {
      const answer = app.ui.choose(question);
      await drawn();
      for (const name of keys) {
        await send(name);
      }
      return answer;
    };
    assert.equal(await ask('enter'), 'cancel');
    assert.equal(await ask('left', 'enter'), 'delete');
    assert.equal(await ask('tab', 'enter'), 'delete');
    assert.equal(await ask('right', 'right', 'enter'), 'cancel');
    assert.equal(await ask('escape'), undefined);
    const answer = app.ui.choose(question);
    await drawn();
    assert.deepEqual([styleOf(face('Delete')), styleOf(face('Cancel'))], [theme.button, theme.buttonFocused]);
    await send('tab', { shift: true });
    assert.equal(styleOf(face('Delete')), theme.buttonFocused);
    await send('escape');
    await answer;
    await host.shutdown();
  });

  test('buttons that do not fit one row take more, and a click presses one', async () => {
    const { app, host, screen, clickOn } = await started(40, 10);
    const labels = ['Overwrite', 'Skip', 'Overwrite all', 'Skip all', 'Cancel'];
    const [first, ...others] = labels.map((label) => ({ value: label, label }));
    assert.ok(first);
    const answer = app.ui.choose({
      title: 'Conflict',
      text: `The file ${'very-'.repeat(30)}long exists already.`,
      buttons: [first, ...others],
    });
    await drawn();
    for (const label of labels) {
      assert.match(screen(), face(label));
    }
    assert.match(screen(), /~/);
    await clickOn('Skip all', 3);
    assert.equal(await answer, 'Skip all');
    await host.shutdown();
  });

  test('buttons without room for their shadows are still all there', async () => {
    const { app, host, screen, clickOn } = await started(40, 10);
    const [first, ...others] = Array.from({ length: 15 }, (_, number) => ({
      value: number,
      label: `No ${number + 10}`,
    }));
    assert.ok(first);
    const answer = app.ui.choose({
      title: 'Many',
      text: 'Pick one.',
      buttons: [first, ...others],
    });
    await drawn();
    for (const { label } of [first, ...others]) {
      assert.ok(screen().includes(label), label);
    }
    assert.match(screen(), /╚═+╝/);
    assert.doesNotMatch(screen(), /[▀▄]/);
    await clickOn('No 24');
    assert.equal(await answer, 14);
    await host.shutdown();
  });

  test('a prompt offers its value selected: typing replaces it', async () => {
    const { app, host, type, send, styleOf, terminal } = await started();
    const answer = app.ui.prompt({
      title: 'Rename',
      text: 'New name:',
      value: 'old.txt',
    });
    await drawn();
    assert.equal(styleOf(/old\.txt/), theme.inputSelected);
    // Enter in the input line presses OK, which shows it.
    assert.match(terminal.screen().join('\n'), /► OK ◄ ▄/);
    assert.equal(styleOf(face('OK')), theme.buttonDefault);
    assert.equal(styleOf(face('Cancel')), theme.button);
    await type('new');
    await send('enter');
    assert.equal(await answer, 'new');
    await host.shutdown();
  });

  test('the label and the cursor are indented alike, and the label is lit while the line has the focus', async () => {
    const { app, host, send, terminal, styleOf } = await started();
    const answer = app.ui.prompt({ title: 'Name', text: 'Label:' });
    await drawn();
    const lines = terminal.screen();
    const row = lines.findIndex((line) => line.includes('Label:'));
    // Behind the frame: a space, then the input line from where its color begins.
    const line = (lines[row]?.indexOf('║') ?? 0) + 2;
    const at = (x: number, y: number) => terminal.frame?.cells[y * terminal.size.columns + x]?.style;
    assert.deepEqual([at(line, row + 1), at(line - 1, row + 1)], [theme.input, theme.dialog]);
    assert.equal(lines[row]?.indexOf('Label:'), line + 1);
    assert.deepEqual(terminal.frame?.cursor, { x: line + 1, y: row + 1 });
    assert.equal(styleOf(/Label:/), theme.labelFocused);
    await send('tab');
    assert.equal(styleOf(/Label:/), theme.dialog);
    await send('escape');
    await answer;
    await host.shutdown();
  });

  test('the cursor keys keep the value and edit it, character by character', async () => {
    const { app, host, type, send, terminal } = await started();
    const edit = async (...steps: (() => Promise<void>)[]) => {
      const answer = app.ui.prompt({
        title: 'Name',
        text: 'Name:',
        value: 'a🚀b',
      });
      await drawn();
      for (const step of steps) {
        await step();
      }
      await send('enter');
      return answer;
    };
    const press = (name: string) => () => send(name);
    assert.equal(await edit(press('end'), () => type('!')), 'a🚀b!');
    assert.equal(await edit(press('left'), press('backspace')), 'ab');
    assert.equal(await edit(press('home'), press('right'), press('delete')), 'ab');
    assert.equal(await edit(press('home'), press('backspace'), () => type('é')), 'éa🚀b');
    assert.equal(await edit(press('backspace')), '');
    assert.equal(await edit(press('delete')), '');
    // The hardware cursor stands after the wide character.
    let at: number | undefined;
    await edit(press('home'), press('right'), press('right'), async () => {
      const line = terminal.screen().findIndex((row) => row.includes('a🚀'));
      const { x = 0, y } = terminal.frame?.cursor ?? {};
      assert.equal(y, line);
      at = x - (terminal.screen()[line]?.indexOf('a🚀') ?? 0);
    });
    assert.equal(at, 3);
    await host.shutdown();
  });

  test('a long value scrolls with the cursor', async () => {
    const { app, host, send, screen } = await started(40, 10);
    const value = `start-${'x'.repeat(60)}-end`;
    const answer = app.ui.prompt({
      title: 'Name',
      text: 'Name:',
      value,
    });
    await drawn();
    assert.match(screen(), /x-end/);
    assert.doesNotMatch(screen(), /start-/);
    await send('home');
    assert.match(screen(), /start-x/);
    await send('enter');
    assert.equal(await answer, value);
    await host.shutdown();
  });

  test('a prompt is cancelled by Esc and by its button, from the keys and the pointer', async () => {
    const { app, host, send, clickOn } = await started();
    const ask = async (close: () => Promise<void>) => {
      const answer = app.ui.prompt({
        title: 'Name',
        text: 'Name:',
        value: 'x',
      });
      await drawn();
      await close();
      return answer;
    };
    assert.equal(await ask(() => send('escape')), undefined);
    assert.equal(await ask(() => clickOn('Cancel')), undefined);
    // The shadow is no part of the button.
    assert.equal(
      await ask(async () => {
        await clickOn('Cancel', 9);
        await send('enter');
      }),
      'x',
    );
    assert.equal(
      await ask(async () => {
        await send('down');
        await send('right');
        await send('enter');
      }),
      undefined,
    );
    assert.equal(
      await ask(async () => {
        await send('tab');
        await send('up');
        await send('tab');
        await send('enter');
      }),
      'x',
    );
    assert.equal(await ask(() => clickOn('OK')), 'x');
    await host.shutdown();
  });

  test('a click in the input line puts the cursor there', async () => {
    const { app, host, send, type, clickOn } = await started();
    const answer = app.ui.prompt({
      title: 'Name',
      text: 'Name:',
      value: 'abcd',
    });
    await drawn();
    await send('tab');
    await clickOn('abcd', 2);
    await type('-');
    await send('enter');
    assert.equal(await answer, 'ab-cd');
    await host.shutdown();
  });

  test('only the last dialog gets input, then the one under it again', async () => {
    const { app, host, screen, send, type } = await started();
    const name = app.ui.prompt({ title: 'Name', text: 'Name:' });
    await drawn();
    await type('a');
    const note = app.ui.message({ title: 'Note', text: 'Wait.' });
    await drawn();
    await type('lost');
    await send('enter');
    await note;
    assert.doesNotMatch(screen(), /Wait/);
    await type('b');
    await send('enter');
    assert.equal(await name, 'ab');
    await host.shutdown();
  });

  test('the close button of the top dialog dismisses it; a dialog under it has none', async () => {
    const { app, host, screen, styleOf, clickOn } = await started();
    const under = app.ui.prompt({ title: 'Name', text: 'Label:' });
    await drawn();
    // In the frame, left of the title.
    assert.match(screen(), /╔═\[×\]═+ Name /);
    assert.equal(styleOf(/×/), theme.dialogIcon);
    const over = app.ui.message({ title: 'A rather long title of a message', text: 'x' });
    await drawn();
    assert.equal(screen().match(/\[×\]/g)?.length, 1);
    assert.match(screen(), /╔═\[×\]═ A rather long title of a message ═+╗/);
    await clickOn('[×]', 1);
    await over;
    await clickOn('[×]', 2);
    assert.equal(await under, undefined);
    await host.shutdown();
  });

  test('a dialog casts a shadow over what is behind it, which takes no click', async () => {
    const { app, host, terminal, send } = await started();
    let closed = false;
    const shown = app.ui.message({ title: 'Note', text: 'Done.' }).then(() => (closed = true));
    await drawn();
    const lines = terminal.screen();
    const top = lines.findIndex((line) => line.includes('╔'));
    const bottom = lines.findIndex((line) => line.includes('╚'));
    const left = lines[top]?.indexOf('╔') ?? 0;
    const right = lines[top]?.indexOf('╗') ?? 0;
    const at = (x: number, y: number) => {
      const cell = terminal.frame?.cells[y * terminal.size.columns + x];
      return [cell?.char, cell?.style];
    };
    const dark = ['░', theme.shadow];
    const plain = ['░', theme.desktop];
    // Two columns to the right, from the second row down to the row below the window.
    assert.deepEqual([at(right + 1, top), at(right + 1, top + 1), at(right + 2, bottom + 1)], [plain, dark, dark]);
    assert.deepEqual(
      [at(right + 3, bottom + 1), at(left + 1, bottom + 1), at(left + 2, bottom + 1)],
      [plain, plain, dark],
    );
    terminal.send({
      type: 'click',
      button: 'left',
      clicks: 1,
      x: right + 1,
      y: top + 1,
    });
    await drawn();
    assert.equal(closed, false);
    await send('enter');
    await shown;
    await host.shutdown();
  });

  test('the cursor of an input line is hidden under another dialog', async () => {
    const { app, host, terminal, send } = await started();
    const name = app.ui.prompt({ title: 'Name', text: 'Name:' });
    await drawn();
    assert.notEqual(terminal.frame?.cursor, undefined);
    const note = app.ui.message({ title: 'Note', text: 'Wait.' });
    await drawn();
    assert.equal(terminal.frame?.cursor, undefined);
    await send('enter');
    await note;
    assert.notEqual(terminal.frame?.cursor, undefined);
    await send('escape');
    await name;
    await host.shutdown();
  });

  test('a dialog outlives a terminal that is too small to show it', async () => {
    const { app, host, screen, send, terminal } = await started();
    const answer = app.ui.choose(question);
    await drawn();
    terminal.resize({ columns: 39, rows: 12 });
    await send('left');
    await send('enter');
    assert.doesNotMatch(screen(), /Delete notes/);
    terminal.resize({ columns: 60, rows: 12 });
    await drawn();
    assert.match(screen(), /Delete notes/);
    await send('enter');
    assert.equal(await answer, 'cancel');
    await host.shutdown();
  });

  test('a plugin builds a dialog of items, its own among them, and decides what a press does', async () => {
    const { app, host, screen, send, type, clickOn } = await started(60, 20);
    let count = 0;
    let typed = '';
    // Takes `+`, and Up while there is something to count down.
    const counter: DialogItem = {
      width: () => 10,
      height: () => 1,
      draw: (surface, focused) => surface.text(0, 0, `count ${count}${focused ? '!' : ''}`, theme.dialog),
      key: ({ key: name }) => {
        if (name !== 'up' || count === 0) {
          return false;
        }
        count--;
        return true;
      },
      type: (text) => {
        typed += text;
        count++;
        return true;
      },
    };
    const radio = app.ui.widgets.radio(
      [
        { value: 'a', label: 'First' },
        { value: 'b', label: 'Second' },
      ],
      'a',
    );
    const box = app.ui.widgets.checkbox('Twice');
    const pressed: (string | undefined)[] = [];
    let allowed = false;
    const dialog = app.ui.open({
      title: 'Own',
      content: [app.ui.widgets.text('Plain'), counter, app.ui.widgets.gap(), radio, box],
      buttons: [{ value: 'go', label: 'Go' }],
      press: (value) => {
        pressed.push(value);
        return allowed;
      },
    });
    await drawn();
    // Nothing was named to have the focus: the button has it.
    assert.match(screen(), /Plain[\s\S]*count 0 [\s\S]*\( \) Second[\s\S]*\[ \] Twice[\s\S]*► Go ◄/);
    // Tab goes through what takes the focus; text is not among it.
    await send('tab');
    assert.match(screen(), /count 0!/);
    await type('+');
    await type('+');
    await send('up');
    assert.deepEqual([typed, count], ['++', 1]);
    await send('up');
    // Not taken: the focus stays on the first item.
    await send('up');
    assert.match(screen(), /count 0!/);
    await send('down');
    await send('down');
    assert.equal(radio.value, 'b');
    await send('down');
    await type(' ');
    assert.equal(box.checked, true);
    // A click gives the focus to what was clicked.
    await clickOn('count');
    assert.match(screen(), /count 0!/);
    await clickOn('First');
    await clickOn('Twice');
    assert.deepEqual([radio.value, box.checked], ['a', false]);
    assert.doesNotMatch(screen(), /count 0!/);
    await send('enter');
    await send('escape');
    assert.deepEqual(pressed, ['go', undefined]);
    assert.match(screen(), /Own/);
    allowed = true;
    await send('enter');
    assert.equal(await dialog.closed, 'go');
    assert.doesNotMatch(screen(), /Own/);
    await host.shutdown();
  });

  test('its owner can close a dialog, also under another one', async () => {
    const { app, host, screen, send } = await started();
    const under = app.ui.open({
      title: 'Under',
      content: [],
      buttons: [{ value: 1, label: 'OK' }],
    });
    const over = app.ui.message({ title: 'Over', text: 'x' });
    await drawn();
    under.close();
    assert.equal(await under.closed, undefined);
    await drawn();
    assert.match(screen(), /Over/);
    await send('enter');
    await over;
    assert.doesNotMatch(screen(), /Under|Over/);
    await host.shutdown();
  });

  test('a failing command is shown with its causes, once', async () => {
    const { app, host, screen, send } = await started();
    const fail = () => app.events.emit('app.error', new Error('could not save', { cause: new Error('disk is gone') }));
    fail();
    await drawn();
    assert.match(screen(), /═ Error ═[\s\S]*could not save[\s\S]*disk is gone/);
    await send('enter');
    fail();
    await drawn();
    assert.doesNotMatch(screen(), /could not save/);
    await host.shutdown();
  });
});
