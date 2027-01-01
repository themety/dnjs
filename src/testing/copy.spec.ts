// F5: what is copied where, and what is asked on the way.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { shown, started } from './file-app.ts';

const OLD = new Date(2020, 0, 1);
const NEW = new Date(2026, 0, 1);
/** The rows of the left panel as `tree` leaves it. */
const ROWS = ['dir', 'link', 'out', 'sub', 'one', 'two'];

/** The left panel on the root with `/dir`, `/link` and two files; the right one in the empty `/out`. */
async function tree(columns = 80, rows = 24) {
  const app = await started(columns, rows);
  const { memory, press, goTo, type } = app;
  for (const directory of ['/out', '/dir', '/dir/inner']) {
    await memory.createDirectory(directory);
  }
  memory.writeFile('/dir/inner/deep', 'deep', NEW);
  memory.writeFile('/dir/top', 'top', NEW);
  memory.writeFile('/one', 'first', NEW);
  memory.writeFile('/two', 'second', NEW);
  await memory.createLink('/link', '/dir');
  await press('r', { ctrl: true });
  await press('tab');
  await goTo('out');
  await press('enter');
  await press('tab');
  /** Presses F5 and confirms what is offered, or `destination` typed over it. */
  const copy = async (destination?: string) => {
    await press('f5');
    if (destination !== undefined) {
      await type(destination);
    }
    await press('enter');
    await shown();
  };
  /** Marks these items of the root, given in the order of the list. */
  const mark = async (...names: string[]) => {
    await press('home');
    let at = 0;
    for (const name of names) {
      for (; at < ROWS.indexOf(name); at++) {
        await press('down');
      }
      // Marking moves the cursor on.
      await press('insert');
      at++;
    }
  };
  /** Selects a radio button of the copy dialog, `steps` below the first. */
  const mode = async (steps: number) => {
    await press('f5');
    await press('down');
    for (let i = 0; i < steps; i++) {
      await press('down');
    }
    await press('enter');
    await shown();
  };
  /** Presses a button of the question about a file that is there; they start on `Overwrite`. */
  const answer = async (label: 'Overwrite' | 'Rename' | 'Skip' | 'Cancel') => {
    for (let i = ['Overwrite', 'Rename', 'Skip', 'Cancel'].indexOf(label); i > 0; i--) {
      await press('right');
    }
    await press('enter');
    await shown();
  };
  return {
    ...app,
    copy,
    mark,
    mode,
    answer,
  };
}

describe('copy', () => {
  test('offers the other directory, with the name for one file, and copies with the date', async () => {
    const { host, memory, press, goTo, screen, names, current } = await tree();
    await goTo('one');
    await press('f5');
    assert.match(screen(), /Copy file "one" to[\s\S]*\/out\/one/);
    assert.match(screen(), /\(•\) Ask before overwrite[\s\S]*\( \) Refresh old files/);
    await press('enter');
    await shown();
    assert.doesNotMatch(screen(), /Copying|Counting|Copy file/);
    assert.equal(memory.readFile('/out/one'), 'first');
    assert.deepEqual((await memory.stat('/out/one')).modified, NEW);
    assert.deepEqual(await names('/out'), ['one']);
    assert.deepEqual(current(), ['file:///one']);
    await goTo('dir');
    await press('f5');
    assert.match(screen(), /Copy directory "dir" to[\s\S]*\/out /);
    await press('escape');
    assert.deepEqual(await names('/out'), ['one']);
    await host.shutdown();
  });

  test('takes a new name for one item, relative to the active panel', async () => {
    const { host, memory, goTo, copy, names } = await tree();
    await goTo('one');
    await copy('renamed');
    await goTo('dir');
    await copy('/out/other');
    assert.equal(memory.readFile('/renamed'), 'first');
    assert.deepEqual(await names('/out/other'), ['inner', 'top']);
    assert.equal(memory.readFile('/out/other/inner/deep'), 'deep');
    await host.shutdown();
  });

  test('creates the directory meant for several items, or for a name that ends in a separator', async () => {
    const { host, memory, mark, goTo, copy, names, current } = await tree();
    await mark('dir', 'one');
    await copy('/new/er');
    assert.deepEqual(await names('/new/er'), ['dir', 'one']);
    assert.equal(memory.readFile('/new/er/dir/inner/deep'), 'deep');
    // What was copied is not marked any more.
    assert.equal(current().length, 1);
    await goTo('two');
    await copy('/single/');
    assert.deepEqual(await names('/single'), ['two']);
    await host.shutdown();
  });

  test('a link to a directory named as the destination is one', async () => {
    const { host, memory, goTo, copy, names } = await tree();
    await goTo('one');
    await copy('/link');
    assert.deepEqual(await names('/dir'), ['inner', 'one', 'top']);
    assert.equal(await memory.readLink('/link'), '/dir');
    await host.shutdown();
  });

  test('refuses several items into a file', async () => {
    const { host, mark, copy, screen, memory } = await tree();
    await mark('one', 'two');
    await copy('/dir/top');
    assert.match(screen(), /The destination is not a directory/);
    assert.equal(memory.readFile('/dir/top'), 'top');
    await host.shutdown();
  });

  test('copies a link as a link, also over a file', async () => {
    const { host, memory, goTo, copy, press, screen } = await tree();
    await goTo('link');
    await copy();
    assert.equal(await memory.readLink('/out/link'), '/dir');
    memory.writeFile('/out/other', 'x', OLD);
    await goTo('link');
    await copy('/out/other');
    assert.match(screen(), /"other" already exists/);
    await press('enter');
    await shown();
    assert.equal(await memory.readLink('/out/other'), '/dir');
    await host.shutdown();
  });

  test('asks about a file that is there: Enter overwrites, Skip keeps it', async () => {
    const { host, memory, goTo, copy, press, answer, screen, current } = await tree();
    memory.writeFile('/out/one', 'old', OLD);
    await goTo('one');
    await copy();
    assert.match(screen(), /"one" already exists[\s\S]*New: 5 {3}1-01-26[\s\S]*Old: 3 {3}1-01-20/);
    await answer('Skip');
    assert.equal(memory.readFile('/out/one'), 'old');
    await copy();
    await press('escape');
    assert.equal(memory.readFile('/out/one'), 'old');
    await copy();
    await answer('Overwrite');
    assert.equal(memory.readFile('/out/one'), 'first');
    assert.deepEqual(current(), ['file:///one']);
    await host.shutdown();
  });

  test('copies under another name, asked for again while that one is taken too', async () => {
    const { host, memory, goTo, copy, press, type, answer, screen, names } = await tree();
    memory.writeFile('/out/one', 'old', OLD);
    memory.writeFile('/out/taken', 'kept', OLD);
    await goTo('one');
    await copy();
    await answer('Rename');
    // No name given: the question is still open.
    await press('escape');
    assert.match(screen(), /"one" already exists/);
    await answer('Rename');
    await type('taken');
    await press('enter');
    await shown();
    assert.match(screen(), /"taken" already exists/);
    await answer('Rename');
    await type('free');
    await press('enter');
    await shown();
    assert.deepEqual(await names('/out'), ['free', 'one', 'taken']);
    assert.deepEqual([memory.readFile('/out/free'), memory.readFile('/out/taken')], ['first', 'kept']);
    await host.shutdown();
  });

  test('For all files answers the further questions too', async () => {
    for (const [label, content] of [
      ['Overwrite', ['first', 'second']],
      ['Skip', ['old', 'old']],
    ] as const) {
      const { host, memory, mark, copy, press, type, answer, screen } = await tree();
      memory.writeFile('/out/one', 'old', OLD);
      memory.writeFile('/out/two', 'old', OLD);
      await mark('one', 'two');
      await copy();
      await press('up');
      await type(' ');
      assert.match(screen(), /\[X\] For all files/);
      await press('down');
      await answer(label);
      assert.doesNotMatch(screen(), /already exists/);
      assert.deepEqual([memory.readFile('/out/one'), memory.readFile('/out/two')], content);
      await host.shutdown();
    }
  });

  test('Cancel in the question ends the whole operation', async () => {
    const { host, memory, mark, copy, answer, names, current } = await tree();
    memory.writeFile('/out/one', 'old', OLD);
    await mark('one', 'two');
    await copy();
    await answer('Cancel');
    assert.deepEqual(await names('/out'), ['one']);
    assert.equal(current().length, 2);
    await host.shutdown();
  });

  test('the mode chosen with the destination decides without asking, and is not remembered', async () => {
    for (const [steps, older, newer] of [
      [1, 'first', 'second'],
      [2, 'old', 'new'],
      [3, 'first', 'new'],
    ] as const) {
      const { host, memory, mark, mode, press, screen } = await tree();
      memory.writeFile('/out/one', 'old', OLD);
      memory.writeFile('/out/two', 'new', new Date(2030, 0, 1));
      await mark('one', 'two');
      await mode(steps);
      assert.doesNotMatch(screen(), /already exists/);
      assert.deepEqual([memory.readFile('/out/one'), memory.readFile('/out/two')], [older, newer], `${steps}`);
      await press('f5');
      assert.match(screen(), /\(•\) Ask before overwrite/);
      await host.shutdown();
    }
  });

  test('merges directories, and keeps what is only in the destination', async () => {
    const { host, memory, goTo, copy, answer, names, screen } = await tree();
    await memory.createDirectory('/out/dir');
    memory.writeFile('/out/dir/own', 'own');
    memory.writeFile('/out/dir/top', 'old', OLD);
    await goTo('dir');
    await copy();
    assert.match(screen(), /"top" already exists/);
    await answer('Overwrite');
    assert.deepEqual(await names('/out/dir'), ['inner', 'own', 'top']);
    assert.equal(memory.readFile('/out/dir/top'), 'top');
    await host.shutdown();
  });

  test('writes nothing through a link that stands where a directory should go', async () => {
    const { host, memory, goTo, copy, screen, names, press } = await tree();
    await memory.createDirectory('/elsewhere');
    await memory.createLink('/out/dir', '/elsewhere');
    await goTo('dir');
    await copy();
    assert.match(screen(), /Cannot copy "\/dir"[\s\S]*A link is in the way/);
    await press('enter');
    assert.deepEqual(await names('/elsewhere'), []);
    await host.shutdown();
  });

  test('refuses a file onto itself, and a directory into itself, also through a link', async () => {
    const { host, memory, goTo, copy, press, screen, names } = await tree();
    for (const [item, destination, reason] of [
      ['one', '/one', 'onto itself'],
      ['one', '/', 'onto itself'],
      ['dir', '/dir/inner', 'into itself'],
      ['dir', '/link/inner/new', 'into itself'],
      ['dir', '/', 'into itself'],
    ] as const) {
      await goTo(item);
      await copy(destination);
      assert.match(screen(), new RegExp(reason), destination);
      await press('enter');
    }
    assert.equal(memory.readFile('/one'), 'first');
    assert.deepEqual(await names('/dir/inner'), ['deep']);
    await host.shutdown();
  });

  test('a failure can be skipped or retried; what was not copied stays marked', async () => {
    const { host, memory, mark, copy, press, screen, names, current } = await tree();
    const real = memory.copyFile.bind(memory);
    let failures = 2;
    memory.copyFile = async (from, to, options) => {
      if (from === '/one' && failures > 0) {
        failures--;
        throw Object.assign(new Error('denied'), {
          name: 'FileError',
          code: 'permission',
          path: from,
        });
      }
      await real(from, to, options);
    };
    await mark('one', 'two');
    await copy();
    assert.match(screen(), /Cannot copy "\/one"[\s\S]*Permission denied/);
    // Skip.
    await press('enter');
    await shown();
    assert.deepEqual(await names('/out'), ['two']);
    assert.deepEqual(current(), ['file:///one']);
    await copy('/out/');
    await press('right');
    await press('right');
    await press('enter');
    await shown();
    assert.deepEqual(await names('/out'), ['one', 'two']);
    await host.shutdown();
  });

  test('shows how far it is, and stops at Cancel between two files', async () => {
    const { host, memory, goTo, copy, press, screen, names } = await tree();
    const real = memory.copyFile.bind(memory);
    const gate = Promise.withResolvers<void>();
    let calls = 0;
    memory.copyFile = async (from, to, options) => {
      if (++calls === 2) {
        await gate.promise;
      }
      await real(from, to, options);
    };
    await goTo('dir');
    await copy();
    assert.match(screen(), /Copying[\s\S]*\/dir\/top[\s\S]*1 of 2 files, 4 of 7 bytes[\s\S]*█+░+[\s\S]*Cancel/);
    await press('escape');
    gate.resolve();
    await shown();
    assert.doesNotMatch(screen(), /Copying/);
    assert.deepEqual([await names('/out/dir'), await names('/out/dir/inner')], [['inner', 'top'], ['deep']]);
    await host.shutdown();
  });

  test('a shutdown while copying begins no further file', async () => {
    const { host, memory, goTo, copy, names } = await tree();
    const real = memory.copyFile.bind(memory);
    const gate = Promise.withResolvers<void>();
    let calls = 0;
    memory.copyFile = async (from, to, options) => {
      calls++;
      await gate.promise;
      await real(from, to, options);
    };
    await goTo('dir');
    await copy();
    await host.shutdown();
    gate.resolve();
    await shown();
    assert.equal(calls, 1);
    assert.deepEqual([await names('/out/dir'), await names('/out/dir/inner')], [['inner'], ['deep']]);
  });

  test('fits the smallest screen, with every choice in sight', async () => {
    const { host, goTo, press, screen } = await tree(40, 10);
    await goTo('one');
    await press('f5');
    for (const text of ['Ask before overwrite', 'Overwrite all', 'Skip all', 'Refresh old files', 'OK', 'Cancel']) {
      assert.ok(screen().includes(text), text);
    }
    assert.match(screen(), /╚═+╝/);
    await host.shutdown();
  });
});
