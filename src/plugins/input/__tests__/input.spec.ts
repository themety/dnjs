import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import type { InputEvent } from 'dnjs-app/plugins/pi-terminal/contract';
import type { VoidCommand } from '../contract.ts';
import { createInput } from '../input.ts';

declare module 'dnjs-app/app' {
  interface Commands {
    'input.open': void;
    'input.quit': void;
    'input.argument': string;
  }
}

/** Never called; the type checker reads it. */
export function typeErrors({ service }: ReturnType<typeof createInput>): void {
  service.bind({
    context: 'panel',
    key: 'f1',
    // @ts-expect-error a key cannot give a command its argument
    command: 'input.argument',
  });
  service.bind({
    context: 'panel',
    key: 'f1',
    // @ts-expect-error no such command
    command: 'input.missing',
  });
  // @ts-expect-error a handler answers at once
  service.on('panel', 'key', async () => true);
}

type Modifiers = { ctrl?: boolean; alt?: boolean; shift?: boolean };

const key = (name: string, modifiers: Modifiers = {}) => ({
  type: 'key' as const,
  key: name,
  ctrl: false,
  alt: false,
  shift: false,
  ...modifiers,
});
const text = (value: string) => ({ type: 'text' as const, text: value });
const click = {
  type: 'click' as const,
  button: 'left' as const,
  clicks: 1,
  x: 2,
  y: 3,
};
const wheel = {
  type: 'wheel' as const,
  delta: 1 as const,
  x: 2,
  y: 3,
};

function setup() {
  const executed: VoidCommand[] = [];
  const registered = new Map<VoidCommand, () => void | Promise<void>>();
  const input = createInput(
    (command) => executed.push(command),
    (command, run) => {
      registered.set(command, run);
      return () => void registered.delete(command);
    },
  );
  const seen: string[] = [];
  /** Records what is offered to `context` and takes it if `takes`. */
  const listen = (context: string, takes: boolean) =>
    (['key', 'text', 'click', 'wheel'] as const).map((type) =>
      input.service.on(context, type, (event) => {
        seen.push(`${context} ${describeEvent(event)}`);
        return takes;
      }),
    );
  return {
    ...input,
    executed,
    registered,
    seen,
    listen,
  };
}

function describeEvent(event: InputEvent): string {
  return event.type === 'key' ? event.key : event.type === 'text' ? event.text : event.type;
}

describe('input routing', () => {
  test('offers an event innermost first and stops where it is taken', () => {
    const { service, receive, seen, listen } = setup();
    listen('commandLine', false);
    listen('panel', true);
    listen('global', true);
    service.focus(['commandLine', 'panel', 'global']);
    receive(key('enter'));
    receive(text('a'));
    assert.deepEqual(seen, ['commandLine enter', 'panel enter', 'commandLine a', 'panel a']);
  });

  test('asks the handlers of a context before its bindings', () => {
    const { service, receive, executed } = setup();
    let line = 'ls';
    service.focus(['commandLine', 'panel', 'global']);
    service.on('commandLine', 'key', (event) => event.key === 'enter' && line !== '');
    service.bind({
      context: 'panel',
      key: 'enter',
      command: 'input.open',
    });
    receive(key('enter'));
    assert.deepEqual(executed, []);
    line = '';
    receive(key('enter'));
    assert.deepEqual(executed, ['input.open']);
  });

  test('runs a binding only with exactly its modifiers', () => {
    const { service, receive, executed } = setup();
    service.bind({
      context: 'global',
      key: 'ctrl+pageUp',
      command: 'input.open',
    });
    receive(key('pageUp'));
    receive(key('pageUp', { ctrl: true, shift: true }));
    receive(key('pageUp', { ctrl: true }));
    assert.deepEqual(executed, ['input.open']);
  });

  test('keeps global keys out from under a dialog, until it is closed', () => {
    const { service, receive, executed, seen, listen } = setup();
    service.focus(['panel', 'global']);
    service.bind({
      context: 'global',
      key: 'f10',
      command: 'input.quit',
    });
    listen('dialog', false);
    const close = service.focus(['dialog']);
    receive(key('f10'));
    assert.deepEqual([executed, seen], [[], ['dialog f10']]);
    close();
    close();
    receive(key('f10'));
    assert.deepEqual(executed, ['input.quit']);
  });

  test('stops when a handler opens a dialog, even if it does not take the key', () => {
    const { service, receive, executed } = setup();
    service.focus(['panel', 'global']);
    service.on('panel', 'key', () => {
      service.focus(['dialog']);
      return false;
    });
    service.bind({
      context: 'panel',
      key: 'f8',
      command: 'input.open',
    });
    service.bind({
      context: 'global',
      key: 'f8',
      command: 'input.quit',
    });
    receive(key('f8'));
    assert.deepEqual(executed, []);
  });

  test('an override stays over chains put on top later', () => {
    const { service, receive, seen, listen } = setup();
    listen('notice', true);
    listen('dialog', true);
    const release = service.override(['notice']);
    service.focus(['dialog']);
    receive(key('enter'));
    release();
    receive(key('enter'));
    assert.deepEqual(seen, ['notice enter', 'dialog enter']);
  });

  test('keeps the topmost chain when a lower one is released first', () => {
    const { service, receive, seen, listen } = setup();
    listen('first', true);
    listen('second', true);
    const releaseFirst = service.focus(['first']);
    const releaseSecond = service.focus(['second']);
    releaseFirst();
    receive(key('enter'));
    releaseSecond();
    receive(key('enter'));
    assert.deepEqual(seen, ['second enter']);
  });

  test('offers only global keys before anything takes the focus', () => {
    const { service, receive, executed } = setup();
    service.bind({
      context: 'global',
      key: 'alt+x',
      command: 'input.quit',
    });
    receive(key('x', { alt: true }));
    assert.deepEqual(executed, ['input.quit']);
  });

  test('starts a pointer event at the context under it, and drops it outside the chain', () => {
    const { service, receive, seen, listen } = setup();
    for (const context of ['commandLine', 'panel', 'global']) {
      listen(context, false);
    }
    service.focus(['commandLine', 'panel', 'global']);
    receive(click);
    assert.deepEqual(seen, []);
    let under: string | undefined = 'panel';
    service.setPointerResolver(({ x, y }) => (x === 2 && y === 3 ? under : undefined));
    receive(click);
    receive(wheel);
    assert.deepEqual(seen.splice(0), ['panel click', 'global click', 'panel wheel', 'global wheel']);
    under = undefined;
    receive(click);
    under = 'panel';
    service.focus(['dialog']);
    receive(click);
    assert.deepEqual(seen, []);
  });

  test('refuses a second binding of a key in a context, until the first is removed', () => {
    const { service } = setup();
    const binding = {
      context: 'panel',
      key: 'f5',
      command: 'input.open',
    } as const;
    const remove = service.bind(binding);
    assert.throws(() => service.bind({ ...binding, command: 'input.quit' }), /already bound in panel: f5/);
    service.bind({ ...binding, context: 'global' });
    remove();
    service.bind(binding);
    remove();
    assert.throws(() => service.bind(binding), /already bound/);
  });

  test('refuses keys that would never arrive', () => {
    const { service } = setup();
    const bind = (name: string) => () =>
      service.bind({
        context: 'panel',
        key: name,
        command: 'input.open',
      });
    for (const name of [
      'a',
      '+',
      'space',
      'shift+a',
      'pageup',
      'shift+ctrl+x',
      'Ctrl+x',
      'f13',
      '',
      'alt+5',
      'alt+0',
    ]) {
      assert.throws(bind(name), /not a key/, name);
    }
    for (const name of ['f12', 'shift+tab', 'ctrl+r', 'alt++', 'ctrl+alt+5', 'ctrl+space', 'ctrl+alt+shift+pageDown']) {
      bind(name)();
    }
  });

  test('lists the bindings a key would reach, without shadowed ones', () => {
    const { service } = setup();
    const bind = (context: string, name: string, label: string) =>
      service.bind({
        context,
        key: name,
        command: 'input.open',
        label,
      });
    bind('global', 'f1', 'global help');
    bind('global', 'f10', 'quit');
    bind('panel', 'f1', 'panel help');
    bind('dialog', 'f2', 'ok');
    service.focus(['panel', 'global']);
    assert.deepEqual(
      service.bindings().map((binding) => binding.label),
      ['panel help', 'quit'],
    );
  });

  test('removes a handler', () => {
    const { receive, seen, listen } = setup();
    for (const remove of listen('global', true)) {
      remove();
    }
    receive(key('enter'));
    assert.deepEqual(seen, []);
  });
});

describe('digits as function keys', () => {
  test('a digit right after Esc is a function key, Esc still arrives', () => {
    assert.deepEqual(offered(key('escape'), 1000, text('5'), text('5')), ['escape', 'f5', '5']);
    assert.deepEqual(offered(key('escape'), text('0')), ['escape', 'f10']);
  });

  test('a late digit, or one after something else, is text', () => {
    assert.deepEqual(offered(key('escape'), 1001, text('5')), ['escape', '5']);
    assert.deepEqual(offered(key('escape'), text('a'), text('5')), ['escape', 'a', '5']);
    assert.deepEqual(offered(key('escape'), click, text('5')), ['escape', '5']);
  });

  test('a double Esc is not a prefix', () => {
    assert.deepEqual(offered(key('escape'), key('escape'), text('7')), ['escape', 'escape', '7']);
    assert.deepEqual(offered(key('escape'), key('escape'), key('escape'), text('7')), [
      'escape',
      'escape',
      'escape',
      'f7',
    ]);
  });

  test('Alt with a digit is the same as typing them quickly', () => {
    assert.deepEqual(offered(key('8', { alt: true })), ['f8']);
    assert.deepEqual(offered(key('8', { ctrl: true, alt: true })), ['8']);
  });

  test('a pasted digit is not a key press', () => {
    assert.deepEqual(offered(key('escape'), { ...text('8'), pasted: true }), ['escape', '8']);
  });

  test('pasted or typed longer text stays text', () => {
    assert.deepEqual(offered(key('escape'), text('55')), ['escape', '55']);
  });
});

describe('command definitions', () => {
  test('registers the command on its target and binds every key in every context, until removed', async () => {
    const { service, receive, executed, registered } = setup();
    const ran: string[] = [];
    const remove = service.command(
      {
        id: 'input.quit',
        contexts: ['panel', 'global'],
        keys: ['f10', 'alt+x'],
        label: 'Quit',
        run: (target: string) => void ran.push(target),
      },
      'here',
    );
    await registered.get('input.quit')?.();
    assert.deepEqual(ran, ['here']);
    for (const context of ['panel', 'global']) {
      const release = service.focus([context]);
      receive(key('f10'));
      receive(key('x', { alt: true }));
      assert.deepEqual(
        service.bindings().map((binding) => [binding.key, binding.label]),
        [
          ['f10', 'Quit'],
          ['alt+x', 'Quit'],
        ],
      );
      release();
    }
    assert.deepEqual(executed.splice(0), ['input.quit', 'input.quit', 'input.quit', 'input.quit']);
    remove();
    receive(key('f10'));
    assert.deepEqual([executed, registered.size, service.bindings()], [[], 0, []]);
  });
});

/** What reaches the handlers when `events` arrive with the given pauses. */
function offered(...steps: (InputEvent | number)[]) {
  const { receive, seen, listen } = setup();
  listen('global', true);
  mock.timers.enable({ apis: ['Date'] });
  try {
    for (const step of steps) {
      if (typeof step === 'number') {
        mock.timers.tick(step);
      } else if (step.type !== 'resize') {
        receive(step);
      }
    }
  } finally {
    mock.timers.reset();
  }
  return seen.map((line) => line.slice('global '.length));
}
