// F6: what is renamed or moved, and what stays where it was.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { shown, started } from './file-app.ts';

const OLD = new Date(2020, 0, 1);

/** `/dir` with a file and a directory in it, two files and the empty `/out`. */
async function tree() {
  const app = await started(80, 24);
  const { memory, press, type, goTo } = app;
  for (const directory of ['/out', '/dir', '/dir/inner']) {
    await memory.createDirectory(directory);
  }
  memory.writeFile('/dir/inner/deep', 'deep');
  memory.writeFile('/dir/top', 'top');
  memory.writeFile('/one', 'first');
  memory.writeFile('/two', 'second');
  await press('r', { ctrl: true });
  /** Presses F6 on `name` and confirms `destination`. */
  const move = async (name: string, destination: string) => {
    await goTo(name);
    await press('f6');
    await type(destination);
    await press('enter');
    await shown();
  };
  return {
    ...app,
    move,
  };
}

/** Makes `rename` fail between `/` and `/out`, as between two devices. */
function separate(memory: Awaited<ReturnType<typeof tree>>['memory']) {
  const real = memory.rename.bind(memory);
  memory.rename = async (from, to, options) => {
    if (from.startsWith('/out/') !== to.startsWith('/out/')) {
      throw Object.assign(new Error('other device'), {
        name: 'FileError',
        code: 'cross-device',
        path: to,
      });
    }
    await real(from, to, options);
  };
}

describe('move', () => {
  test('renames a file and a directory, and the cursor follows', async () => {
    const { host, memory, move, names, current } = await tree();
    await move('one', 'renamed');
    assert.deepEqual(current(), ['file:///renamed']);
    assert.equal(memory.readFile('/renamed'), 'first');
    await move('dir', 'other');
    assert.deepEqual(current(), ['file:///other']);
    assert.deepEqual(await names(), ['other', 'out', 'renamed', 'sub', 'two']);
    assert.equal(memory.readFile('/other/inner/deep'), 'deep');
    await host.shutdown();
  });

  test('moves the marked items into a directory that is made for them', async () => {
    const { host, press, type, goTo, names } = await tree();
    await goTo('one');
    await press('insert');
    await press('insert');
    await press('f6');
    await type('/new/er');
    await press('enter');
    await shown();
    assert.deepEqual(await names('/new/er'), ['one', 'two']);
    assert.deepEqual(await names(), ['dir', 'new', 'out', 'sub']);
    await host.shutdown();
  });

  for (const devices of ['one device', 'two devices']) {
    test(`merges directories on ${devices}; a skipped file stays with its directory`, async () => {
      const { host, memory, move, press, names, screen } = await tree();
      if (devices === 'two devices') {
        separate(memory);
      }
      await memory.createDirectory('/out/dir');
      memory.writeFile('/out/dir/top', 'old', OLD);
      await move('dir', '/out');
      assert.match(screen(), /Move[\s\S]*"top" already exists/);
      // Skip.
      await press('right');
      await press('right');
      await press('enter');
      await shown();
      assert.deepEqual([await names('/dir'), await names('/out/dir')], [['top'], ['inner', 'top']]);
      assert.equal(memory.readFile('/out/dir/top'), 'old');
      await move('dir', '/out');
      // Overwrite.
      await press('enter');
      await shown();
      assert.deepEqual(await names(), ['one', 'out', 'sub', 'two']);
      assert.equal(memory.readFile('/out/dir/top'), 'top');
      assert.equal(memory.readFile('/out/dir/inner/deep'), 'deep');
      await host.shutdown();
    });
  }

  test('to another device copies, then removes; a link moves as a link', async () => {
    const { host, memory, move, press, names } = await tree();
    separate(memory);
    await memory.createLink('/link', '/dir');
    await press('r', { ctrl: true });
    await move('link', '/out/');
    await move('dir', '/out');
    await move('one', '/out/uno');
    assert.equal(await memory.readLink('/out/link'), '/dir');
    assert.deepEqual(await names('/out'), ['dir', 'link', 'uno']);
    assert.deepEqual(await names('/out/dir/inner'), ['deep']);
    assert.deepEqual(await names(), ['out', 'sub', 'two']);
    await host.shutdown();
  });

  test('keeps the source of a file that could not be copied to another device', async () => {
    const { host, memory, move, press, names, screen } = await tree();
    separate(memory);
    const real = memory.copyFile.bind(memory);
    memory.copyFile = async (from, to, options) => {
      if (from === '/dir/top') {
        throw new Error('broken disk');
      }
      await real(from, to, options);
    };
    await move('dir', '/out');
    assert.match(screen(), /Cannot move "\/dir\/top"[\s\S]*broken disk/);
    // Skip.
    await press('enter');
    await shown();
    assert.deepEqual([await names('/dir'), await names('/out/dir')], [['top'], ['inner']]);
    await host.shutdown();
  });

  test('refuses a file onto itself and a directory into itself, and makes nothing there', async () => {
    const { host, memory, move, press, names, screen } = await tree();
    for (const [item, destination, reason] of [
      ['one', '/one', 'moved onto itself'],
      ['dir', '/dir/inner/new', 'moved into itself'],
    ] as const) {
      await move(item, destination);
      assert.match(screen(), new RegExp(reason), destination);
      await press('enter');
      await shown();
    }
    assert.equal(memory.readFile('/one'), 'first');
    assert.deepEqual(await names('/dir/inner'), ['deep']);
    await host.shutdown();
  });

  test('changes only the case of a name where case does not count', async () => {
    const { host, memory, move, names } = await tree();
    // Looks up as a case-insensitive filesystem does; listing keeps the name as it is.
    const stat = memory.stat.bind(memory);
    memory.stat = (path) => stat(path === '/DIR' ? '/dir' : path);
    await move('dir', 'DIR');
    assert.deepEqual(await names(), ['DIR', 'one', 'out', 'sub', 'two']);
    await host.shutdown();
  });

  test('fits the smallest screen', async () => {
    const { host, press, screen } = await started(40, 10);
    await press('down');
    await press('f6');
    for (const text of ['Rename or move', 'Refresh old files', 'OK', 'Cancel']) {
      assert.ok(screen().includes(text), text);
    }
    await host.shutdown();
  });
});
