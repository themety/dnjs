// The screen as a user sees it: the terminal plugin, input, ui and plugins that add views.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { App, Plugin } from 'dnjs-app/app';
import type { Placement, Surface, Widget } from 'dnjs-app/plugins/ui/contract';
import { createKernel } from '../kernel/kernel.ts';
import { input } from '../plugins/input/index.ts';
import { menu } from '../plugins/menu/index.ts';
import { createTerminalPlugin } from '../plugins/pi-terminal/plugin.ts';
import { ui } from '../plugins/ui/index.ts';
import { theme } from '../plugins/ui/theme.ts';
import { createMemoryTerminal } from './memory-terminal.ts';

declare module 'dnjs-app/app' {
  interface Commands {
    'ui.help': void;
    'ui.other': void;
  }
}

/** A frame is drawn after the current turn. */
const drawn = () => new Promise((resolve) => setImmediate(resolve));

const key = (name: string) => ({
  type: 'key' as const,
  key: name,
  ctrl: false,
  alt: false,
  shift: false,
});
const click = (x: number, y: number) => ({
  type: 'click' as const,
  button: 'left' as const,
  clicks: 1,
  x,
  y,
});

async function started(columns = 60, rows = 12) {
  const terminal = createMemoryTerminal({ columns, rows });
  const errors: Error[] = [];
  let app!: App;
  let helped = 0;
  const probe: Plugin = {
    id: 'probe',
    activate(value) {
      app = value;
      app.events.on('app.error', (error) => void errors.push(error));
      app.commands.register('ui.help', () => {
        helped++;
      });
      button(app, 'f1', 'Help');
    },
  };
  const plugins = [input, menu, createTerminalPlugin('memory-terminal', () => terminal), ui, probe];
  const host = createKernel(plugins, assert.fail);
  await host.start();
  await drawn();
  return {
    terminal,
    errors,
    app,
    host,
    helped: () => helped,
  };
}

/**
 * A key with a button in the bar. A button belongs to a command, so each label is a command of its own, which
 * does what `ui.help` does.
 */
function button(app: App, name: string, label: string): void {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- registered here, for this test only
  const command = `ui.${label.toLowerCase()}` as 'ui.help';
  // The first key of a command adds its button; the probe has registered `ui.help` already.
  if (!app.input.keys(command).length) {
    if (command !== 'ui.help') {
      app.commands.register(command, () => app.commands.execute('ui.help'));
    }
    app.ui.keyBar.add({ command, label });
  }
  app.input.bind({
    context: 'global',
    key: name,
    command,
  });
}

/** A widget two rows high in its parent. */
const at = (widget: Widget, x: number, y: number, width: number) => ({
  widget,
  x,
  y,
  width,
  height: 2,
});

/** A view that says where it is and counts its frames. */
function labelled(label: string, context: string, area: 'main' | 'bottom' = 'main') {
  const view = {
    area,
    context,
    frames: 0,
    draw(surface: Surface) {
      view.frames++;
      surface.text(0, 0, `${label} ${surface.width}x${surface.height}`, theme.text);
    },
  };
  return view;
}

describe('ui plugin', () => {
  test('draws the desktop and the function-key bar with the labels of the bindings', async () => {
    const { terminal, app, host } = await started(80);
    const screen = terminal.screen();
    assert.equal(screen.length, 12);
    assert.equal(screen[0], '░'.repeat(80));
    assert.equal(screen[11]?.trimEnd(), ' F1 Help');
    const style = (x: number) => terminal.frame?.cells[11 * 80 + x]?.style;
    assert.deepEqual([style(0), style(1), style(3)], [theme.bar, theme.barKey, theme.bar]);
    for (const [name, label] of [
      ['f5', 'Copy'],
      ['f6', 'Move'],
      ['f7', 'Folder'],
      ['f8', 'Delete'],
    ] as const) {
      button(app, name, label);
    }
    await drawn();
    assert.equal(terminal.screen()[11]?.trimEnd(), ' F1 Help  F5 Copy  F6 Move  F7 Folder  F8 Delete');
    // Narrower: first the keys move together, then the longest labels are cut.
    terminal.resize({ columns: 44, rows: 12 });
    assert.equal(terminal.screen()[11]?.trimEnd(), ' F1 Help F5 Copy F6 Move F7 Folder F8 Delete');
    terminal.resize({ columns: 40, rows: 12 });
    assert.equal(terminal.screen()[11], ' F1 Help F5 Copy F6 Move F7 Fold F8 Dele');
    await host.shutdown();
  });

  test('shows combinations after the function keys, and what has two keys once', async () => {
    const { terminal, app, host, helped } = await started(80);
    for (const [name, label] of [
      ['ctrl+r', 'Reload'],
      ['ctrl+pageUp', 'Up'],
      ['insert', 'Mark'],
      // The same as F1 does, under the same name.
      ['ctrl+h', 'Help'],
    ] as const) {
      button(app, name, label);
    }
    await drawn();
    const bar = () => terminal.screen()[11]?.trimEnd();
    assert.equal(bar(), ' F1 Help  Ctrl+R Reload  Ctrl+PgUp Up  Ins Mark');
    terminal.send(click(bar()?.indexOf('Reload') ?? 0, 11));
    assert.equal(helped(), 1);
    // The other key of a command shows up when the first one is taken.
    app.input.bind({
      context: 'panel',
      key: 'f1',
      command: 'ui.other',
    });
    app.ui.keyBar.add({ command: 'ui.other', label: 'Other' });
    app.input.focus(['panel', 'global']);
    await drawn();
    assert.match(bar() ?? '', /^ F1 Other {2}.*Ctrl\+H Help/);
    await host.shutdown();
  });

  test('gives bottom views their rows and main the rest, on every size', async () => {
    const { terminal, app, host } = await started();
    app.ui.add(labelled('main', 'panel'));
    app.ui.add(labelled('line', 'commandLine', 'bottom'));
    await drawn();
    assert.match(terminal.screen()[0] ?? '', /^main 60x10/);
    assert.match(terminal.screen()[10] ?? '', /^line 60x1/);
    terminal.resize({ columns: 80, rows: 20 });
    assert.match(terminal.screen()[0] ?? '', /^main 80x18/);
    await host.shutdown();
  });

  test('draws once however often a frame is asked for, and not for ever', async () => {
    const { app, host } = await started();
    const view = labelled('main', 'panel');
    const remove = app.ui.add({
      ...view,
      draw(surface) {
        view.draw(surface);
        app.ui.invalidate();
      },
    });
    app.ui.invalidate();
    app.ui.invalidate();
    await drawn();
    await drawn();
    assert.equal(view.frames, 1);
    remove();
    await drawn();
    assert.equal(view.frames, 1);
    await host.shutdown();
  });

  test('a view that throws is reported, the rest is drawn', async () => {
    const { terminal, errors, app, host } = await started();
    app.ui.add({
      area: 'main',
      context: 'broken',
      draw() {
        throw new Error('boom');
      },
    });
    await drawn();
    assert.equal(errors[0]?.message, 'a view failed to draw');
    assert.match(terminal.screen().join('\n'), /a view failed to draw[\s\S]*boom/);
    // The view fails again with every frame, but its error is shown once.
    terminal.send(key('escape'));
    await drawn();
    assert.doesNotMatch(terminal.screen().join('\n'), /boom/);
    assert.match(terminal.screen()[11] ?? '', /F1 Help/);
    await host.shutdown();
  });

  test('keeps the bar up to date, and never runs a key that left the focus', async () => {
    const { terminal, app, host, helped } = await started();
    app.input.bind({
      context: 'panel',
      key: 'f6',
      command: 'ui.other',
    });
    app.ui.keyBar.add({ command: 'ui.other', label: 'Move' });
    const close = app.input.focus(['panel', 'global']);
    await drawn();
    assert.match(terminal.screen()[11] ?? '', /6 Move/);
    close();
    // Clicked before the next frame.
    // ` F1 Help  F6 Move`
    terminal.send(click(11, 11));
    assert.equal(helped(), 0);
    await drawn();
    assert.doesNotMatch(terminal.screen()[11] ?? '', /Mo/);
    await host.shutdown();
  });

  test('keeps drawing after the terminal refused a frame', async () => {
    const { terminal, errors, app, host } = await started();
    const draw = terminal.draw.bind(terminal);
    terminal.draw = () => {
      throw new Error('bad color');
    };
    app.ui.invalidate();
    await drawn();
    assert.equal(errors[0]?.message, 'the screen failed to draw');
    terminal.draw = draw;
    app.ui.add(labelled('main', 'panel'));
    await drawn();
    assert.match(terminal.screen()[0] ?? '', /^main/);
    await host.shutdown();
  });

  test('takes heights that are not whole rows as what they can be', async () => {
    const { terminal, app, host } = await started();
    app.ui.add(labelled('main', 'panel'));
    for (const height of [Number.NaN, -3, 1.5]) {
      app.ui.add({ ...labelled('line', 'commandLine', 'bottom'), height });
    }
    await drawn();
    assert.match(terminal.screen()[0] ?? '', /^main 60x10/);
    assert.match(terminal.screen()[10] ?? '', /^line 60x1/);
    await host.shutdown();
  });

  test('a click goes to the view under the pointer, or runs the key of the bar', async () => {
    const { terminal, app, host, helped } = await started();
    const clicked: string[] = [];
    app.ui.add(labelled('main', 'panel'));
    app.ui.add(labelled('line', 'commandLine', 'bottom'));
    app.input.focus(['commandLine', 'panel', 'global']);
    for (const context of ['commandLine', 'panel']) {
      app.input.on(context, 'click', () => {
        clicked.push(context);
        return true;
      });
    }
    await drawn();
    terminal.send(click(3, 2));
    terminal.send(click(3, 10));
    // ` F1 Help`: a key with its label reacts, the space around it does not.
    for (const x of [0, 8, 9, 20, 50]) {
      terminal.send(click(x, 11));
    }
    assert.deepEqual([clicked, helped()], [['panel', 'commandLine'], 0]);
    terminal.send(click(1, 11));
    terminal.send(click(7, 11));
    assert.equal(helped(), 2);
    await host.shutdown();
  });

  test('a view gets the pointer over it in its own coordinates, while its context has focus', async () => {
    const { terminal, app, host } = await started();
    const seen: [string, string, number, number][] = [];
    const view = (name: string, context: string, area: 'main' | 'bottom') => ({
      ...labelled(name, context, area),
      pointer: ({ type, x, y }: { type: string; x: number; y: number }) => {
        seen.push([name, type, x, y]);
        return true;
      },
    });
    app.ui.add(view('main', 'panel', 'main'));
    const removeLine = app.ui.add(view('line', 'commandLine', 'bottom'));
    app.input.focus(['commandLine', 'panel', 'global']);
    await drawn();
    terminal.send(click(3, 10));
    terminal.send({
      type: 'wheel',
      delta: 1,
      x: 4,
      y: 2,
    });
    assert.deepEqual(seen.splice(0), [
      ['line', 'click', 3, 0],
      ['main', 'wheel', 4, 2],
    ]);
    const close = app.input.focus(['dialog']);
    terminal.send(click(3, 10));
    close();
    removeLine();
    await drawn();
    terminal.send(click(3, 10));
    assert.deepEqual(seen, [['main', 'click', 3, 10]]);
    await host.shutdown();
  });

  test('draws the children of a widget over it, and offers the pointer from the innermost one up', async () => {
    const { terminal, errors, app, host } = await started();
    const seen: [string, number, number][] = [];
    const widget = (name: string, takes: boolean, ...children: Placement[]): Widget => ({
      draw: (surface) => surface.text(0, 0, name.repeat(surface.width), theme.text),
      layout: () => children,
      pointer: ({ x, y }) => {
        seen.push([name, x, y]);
        return takes;
      },
    });
    const broken: Widget = {
      draw() {
        throw new Error('boom');
      },
      layout: () => [at(widget('b', false), 0, 0, 2)],
    };
    // `i` is wider than what is left of `c`, and is cut off there.
    const inner = widget('i', false);
    const child = widget('c', false, at(inner, 3, 1, 10));
    const taking = widget('t', true);
    app.ui.add({
      area: 'main',
      context: 'panel',
      ...widget('r', true, at(broken, 0, 5, 4), at(child, 2, 1, 6), at(taking, 8, 1, 3)),
    });
    app.input.focus(['panel', 'global']);
    await drawn();
    const screen = terminal.screen();
    // Left of the dialog about the broken widget.
    assert.deepEqual(
      screen.slice(1, 4).map((line) => line.slice(0, 12)),
      ['░░ccccccttt░', '░░░░░iii░░░░', '░'.repeat(12)],
    );
    assert.equal(errors[0]?.message, 'a view failed to draw');
    // Its child is there all the same.
    assert.match(screen[5] ?? '', /^bb░/);
    // The dialog about the broken widget is in the way.
    terminal.send(key('escape'));
    await drawn();
    terminal.send(click(6, 2));
    assert.deepEqual(seen.splice(0), [
      ['i', 1, 0],
      ['c', 4, 1],
      ['r', 6, 2],
    ]);
    terminal.send(click(9, 2));
    assert.deepEqual(seen, [['t', 1, 1]]);
    await host.shutdown();
  });

  test('a view removed while a click is on its way does not get it', async () => {
    const { terminal, app, host } = await started();
    let clicks = 0;
    let remove: (() => void) | undefined;
    app.input.on('panel', 'click', () => {
      remove?.();
      return false;
    });
    remove = app.ui.add({ ...labelled('main', 'panel'), pointer: () => ++clicks > 0 });
    app.input.focus(['panel', 'global']);
    await drawn();
    terminal.send(click(3, 2));
    assert.equal(clicks, 0);
    await host.shutdown();
  });

  test('in a small terminal shows only a notice, and no key but quit acts', async () => {
    const { terminal, app, host, helped } = await started();
    const view = labelled('main', 'panel');
    let pressed = 0;
    app.ui.add(view);
    app.input.focus(['panel', 'global']);
    app.input.on('panel', 'key', () => {
      pressed++;
      return true;
    });
    await drawn();
    const frames = view.frames;
    terminal.resize({ columns: 39, rows: 12 });
    assert.deepEqual(
      terminal
        .screen()
        .slice(0, 2)
        .map((line) => line.trimEnd()),
      ['Terminal too small', '40x10 is needed'],
    );
    // A dialog opened now could not be seen either.
    const closeDialog = app.input.focus(['panel']);
    terminal.send(key('f8'));
    terminal.send(key('f1'));
    closeDialog();
    assert.deepEqual([pressed, helped(), view.frames], [0, 0, frames]);
    terminal.resize({ columns: 40, rows: 10 });
    terminal.send(key('f8'));
    assert.equal(pressed, 1);
    await host.shutdown();
  });

  test('Alt+X quits, in a small terminal too', async () => {
    for (const columns of [60, 20]) {
      const { terminal } = await started(columns, 12);
      terminal.send({ ...key('x'), alt: true });
      await drawn();
      assert.equal(terminal.state, 'stopped', String(columns));
    }
  });
});
