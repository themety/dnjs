// File operations started from the panels, over a filesystem in memory.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { shown, started } from './file-app.ts';

/** `/dir` with a file and a directory in it, `/link` to it, and two files. */
async function tree() {
  const app = await started();
  const { memory } = app;
  await memory.createDirectory('/dir');
  await memory.createDirectory('/dir/inner');
  memory.writeFile('/dir/inner/deep', 'x');
  memory.writeFile('/dir/top', 'x');
  memory.writeFile('/one', 'x');
  memory.writeFile('/two', 'x');
  await memory.createLink('/link', '/dir');
  await app.press('r', { ctrl: true });
  /** Presses F8 and confirms. */
  const remove = async () => {
    await app.press('f8');
    await app.press('enter');
  };
  /** Presses a button of the question on the screen. */
  const answer = async (label: string) => {
    const failure = app.screen().includes('Cannot delete');
    const labels = failure ? ['Skip', 'Skip all', 'Retry', 'Cancel'] : ['Yes', 'All', 'No', 'Cancel'];
    // The question starts on the answer that keeps.
    const from = labels.indexOf(failure ? 'Skip' : 'No');
    for (let at = from; at !== labels.indexOf(label); at = (at + 1) % labels.length) {
      await app.press('right');
    }
    await app.press('enter');
  };
  /** Makes `remove` of these paths fail, as often as asked. */
  const failing = (times: number, ...paths: string[]) => {
    const real = memory.remove.bind(memory);
    const left = new Map(paths.map((path) => [path, times]));
    memory.remove = async (path) => {
      const more = left.get(path) ?? 0;
      if (more > 0) {
        left.set(path, more - 1);
        throw Object.assign(new Error('denied'), {
          name: 'FileError',
          code: 'permission',
          path,
        });
      }
      await real(path);
    };
  };
  return {
    ...app,
    remove,
    answer,
    failing,
  };
}

const ALL = ['dir', 'link', 'one', 'sub', 'two'];

/** `started` with F7 and a name. */
async function creating() {
  const app = await started();
  const create = async (name: string) => {
    await app.press('f7');
    if (name) {
      await app.type(name);
    }
    await app.press('enter');
  };
  return {
    ...app,
    create,
  };
}

describe('delete', () => {
  test('asks first: Cancel and Esc keep everything, Enter deletes', async () => {
    const { host, press, names, goTo, screen } = await tree();
    await goTo('one');
    await press('f8');
    assert.match(screen(), /Delete "one"\?/);
    await press('right');
    await press('enter');
    await press('f8');
    await press('escape');
    assert.deepEqual(await names(), ALL);
    await press('f8');
    await press('enter');
    assert.deepEqual(await names(), ['dir', 'link', 'sub', 'two']);
    await host.shutdown();
  });

  test('removes what is marked, and leaves the cursor where it was', async () => {
    const { host, press, names, goTo, remove, current, screen, terminal } = await tree();
    assert.match(terminal.screen()[11] ?? '', /F8 Delete/);
    // Directories come first; `one` and `two` are the last two.
    await goTo('one');
    await press('insert');
    await press('insert');
    await press('f8');
    assert.match(screen(), /Delete 2 items\?/);
    await press('escape');
    await remove();
    assert.deepEqual(await names(), ['dir', 'link', 'sub']);
    // The cursor was on the last row, and is on the last one again.
    assert.deepEqual(current(), ['file:///sub']);
    assert.doesNotMatch(screen(), /Delet(ed|ing)/);
    await host.shutdown();
  });

  test('does nothing on the way up', async () => {
    const { host, press, names, screen } = await tree();
    await press('enter');
    await press('home');
    await press('f8');
    assert.doesNotMatch(screen(), /Delete "/);
    assert.deepEqual(await names(), ALL);
    await host.shutdown();
  });

  test('removes a link and not what it leads to', async () => {
    const { host, names, goTo, remove } = await tree();
    await goTo('link');
    await remove();
    assert.deepEqual(await names(), ['dir', 'one', 'sub', 'two']);
    assert.deepEqual(await names('/dir'), ['inner', 'top']);
    await host.shutdown();
  });

  test('asks about every directory that is not empty, until told All', async () => {
    const { host, names, goTo, remove, answer, screen } = await tree();
    await goTo('dir');
    await remove();
    assert.match(screen(), /"dir" is not empty/);
    await answer('Yes');
    assert.match(screen(), /"inner" is not empty/);
    await answer('No');
    // What is kept keeps its parents, without a complaint about them.
    assert.doesNotMatch(screen(), /not empty|Cannot delete/);
    assert.deepEqual([await names('/dir'), await names('/dir/inner')], [['inner'], ['deep']]);
    await goTo('dir');
    await remove();
    await answer('All');
    assert.deepEqual(await names(), ['link', 'one', 'sub', 'two']);
    await host.shutdown();
  });

  test('removes nothing through a link that took the place of a directory during the question', async () => {
    const { host, memory, names, goTo, remove, answer } = await tree();
    await memory.createDirectory('/sub/precious');
    memory.writeFile('/sub/top', 'x');
    await goTo('dir');
    await remove();
    await memory.rename('/dir', '/moved');
    await memory.createLink('/dir', '/sub');
    await answer('All');
    // The link is gone, what it led to is whole.
    assert.deepEqual(await names(), ['link', 'moved', 'one', 'sub', 'two']);
    assert.deepEqual(await names('/sub'), ['precious', 'top']);
    await host.shutdown();
  });

  test('Cancel in the question stops the whole operation', async () => {
    const { host, press, names, goTo, remove, answer } = await tree();
    await goTo('dir');
    // Marks `dir`, then `one`.
    for (const key of ['insert', 'down', 'down', 'insert']) {
      await press(key);
    }
    await remove();
    await answer('Cancel');
    assert.deepEqual(await names(), ALL);
    await host.shutdown();
  });

  test('a failure can be skipped, for this one or for all, retried, or ends the work', async () => {
    for (const [answers, left] of [
      [
        ['Skip', 'Skip'],
        ['one', 'two'],
      ],
      [['Skip all'], ['one', 'two']],
      [['Retry', 'Retry'], []],
      [['Cancel'], ['one', 'two']],
    ] as const) {
      const { host, press, names, goTo, remove, answer, failing, screen, current } = await tree();
      failing(1, '/one', '/two');
      await goTo('one');
      await press('insert');
      await press('insert');
      await remove();
      for (const label of answers) {
        assert.match(screen(), /Cannot delete "\/(one|two)"[\s\S]*Permission denied/);
        await answer(label);
      }
      assert.doesNotMatch(screen(), /Cannot delete/, answers.join());
      assert.deepEqual(await names(), ['dir', 'link', 'sub', ...left].toSorted(), answers.join());
      // What could not be removed stays marked.
      assert.equal(current().length, left.length || 1, answers.join());
      await host.shutdown();
    }
  });

  test('shows what it is busy with, and stops at Cancel between two entries', async () => {
    const { host, memory, press, names, goTo, remove, answer, screen } = await tree();
    const real = memory.remove.bind(memory);
    const gate = Promise.withResolvers<void>();
    memory.remove = async (path) => {
      await gate.promise;
      await real(path);
    };
    await goTo('dir');
    await remove();
    await answer('All');
    await shown();
    assert.match(screen(), /Deleting[\s\S]*\/dir\/inner\/deep[\s\S]*Deleted: 0[\s\S]*Cancel/);
    // Nothing under the window takes a key.
    await press('f7');
    assert.doesNotMatch(screen(), /Create directory/);
    await press('escape');
    assert.match(screen(), /Deleting/);
    gate.resolve();
    await shown();
    assert.doesNotMatch(screen(), /Deleting/);
    // The entry that was being removed is gone, the rest is there.
    assert.deepEqual([await names('/dir'), await names('/dir/inner')], [['inner', 'top'], []]);
    await host.shutdown();
  });

  test('a shutdown while deleting removes nothing further', async () => {
    const { host, memory, names, goTo, remove, answer } = await tree();
    const real = memory.remove.bind(memory);
    const gate = Promise.withResolvers<void>();
    let calls = 0;
    memory.remove = async (path) => {
      calls++;
      await gate.promise;
      await real(path);
    };
    await goTo('dir');
    await remove();
    await answer('All');
    await shown();
    await host.shutdown();
    gate.resolve();
    await shown();
    assert.equal(calls, 1);
    assert.deepEqual([await names('/dir'), await names('/dir/inner')], [['inner', 'top'], []]);
  });

  test('a panel inside a removed directory goes up', async () => {
    const { host, press, goTo, remove, answer, screen } = await tree();
    await press('tab');
    await goTo('dir');
    await press('enter');
    await press('tab');
    await goTo('dir');
    await remove();
    await answer('All');
    assert.doesNotMatch(screen(), /Not found|\/dir/);
    await host.shutdown();
  });
});

describe('file operations', () => {
  test('F7 creates a directory in the active panel and both panels show it', async () => {
    const { host, create, press, names, screen, terminal } = await creating();
    assert.match(terminal.screen()[11] ?? '', /F7 MkDir/);
    await create('new');
    assert.deepEqual(await names(), ['new', 'sub']);
    assert.equal(screen().match(/║new +│/g)?.length, 2);
    // In the other panel, inside `sub`.
    await press('tab');
    await press('down');
    await press('down');
    await press('enter');
    await create('inner');
    assert.deepEqual(await names('/sub'), ['inner']);
    await host.shutdown();
  });

  test('puts the cursor of the active panel on the new directory, also out of sight', async () => {
    const { host, memory, create, press, current, screen } = await creating();
    // Enough to put the new one out of sight.
    for (let number = 10; number < 30; number++) {
      await memory.createDirectory(`/dir${number}`);
    }
    await create('zzz');
    assert.deepEqual(current(), ['file:///zzz']);
    // Its row in the active panel; the other panel stays at the top.
    assert.equal(screen().match(/║zzz +│/g)?.length, 1);
    // What is not listed here, or was not created, leaves the cursor alone.
    await create('sub/inner');
    assert.deepEqual(current(), ['file:///zzz']);
    await create('dir10');
    await press('enter');
    assert.deepEqual(current(), ['file:///zzz']);
    await host.shutdown();
  });

  test('takes a path, relative to the panel or absolute', async () => {
    const { host, create, names } = await creating();
    await create('sub/deeper');
    await create('/sub/deeper/last');
    assert.deepEqual([await names('/sub'), await names('/sub/deeper')], [['deeper'], ['last']]);
    await host.shutdown();
  });

  test('creates nothing after Esc or without a name', async () => {
    const { host, create, press, names, screen, terminal } = await creating();
    await press('f7');
    terminal.send({ type: 'text', text: 'no' });
    await press('escape');
    await create('');
    assert.deepEqual(await names(), ['sub']);
    assert.doesNotMatch(screen(), /Create directory/);
    await host.shutdown();
  });

  test('says why a directory cannot be created', async () => {
    const { host, create, press, names, screen } = await creating();
    for (const [name, reason] of [
      ['sub', 'Already exists'],
      ['missing/child', 'Not found'],
    ] as const) {
      await create(name);
      assert.match(screen(), new RegExp(`${name}[^\\n]*\\n[^\\n]*${reason}`));
      await press('enter');
      assert.doesNotMatch(screen(), /Create directory/);
    }
    assert.deepEqual(await names(), ['sub']);
    await host.shutdown();
  });
});
