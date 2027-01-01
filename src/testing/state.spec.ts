// The state from one run of the application to the next.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { App, Plugin } from 'dnjs-app/app';
import type { State } from 'dnjs-app/plugins/state/contract';
import { createKernel } from '../kernel/kernel.ts';
import { filesystems } from '../plugins/filesystems/index.ts';
import { state } from '../plugins/state/index.ts';
import { createMemoryFileSystem, type MemoryFileSystem } from './memory-fs.ts';

declare module 'dnjs-app/plugins/state/contract' {
  interface SavedState {
    'probe.count': number;
  }
}

const FILE = '/state/dnjs/state.json';

/** Never called; the type checker reads it. */
export function typeErrors(app: App): void {
  // @ts-expect-error a key no plugin declared
  app.state.set('probe.missing', 1);
  // @ts-expect-error not what the key holds
  app.state.set('probe.count', 'one');
}

/** One run over the same files. `start` acts in the activation of a plugin, `end` in its deactivation. */
async function session(
  memory: MemoryFileSystem,
  end: (service: State) => void = () => {},
  unreported: (error: Error) => void = assert.fail,
) {
  let found: unknown;
  let service!: State;
  const fake: Plugin = {
    id: 'memory-fs',
    activate: (app) => app.filesystems.register(memory),
  };
  const probe: Plugin = {
    id: 'probe',
    activate(app) {
      service = app.state;
      found = service.get('probe.count');
    },
    deactivate: () => end(service),
  };
  const host = createKernel([filesystems, fake, state, probe], unreported);
  await host.start();
  await host.shutdown();
  return found;
}

describe('state plugin', () => {
  test('keeps what is set on the way out for the next run', async () => {
    const memory = createMemoryFileSystem('file');
    assert.equal(await session(memory, (service) => service.set('probe.count', 1)), undefined);
    assert.equal(await session(memory, (service) => service.set('probe.count', 2)), 1);
    assert.equal(await session(memory), 2);
  });

  test('keeps the keys of plugins that are not there', async () => {
    const memory = createMemoryFileSystem('file');
    await session(memory, (service) => service.set('probe.count', 1));
    memory.writeFile(FILE, '{"other.key":[true],"probe.count":1}');
    await session(memory, (service) => service.set('probe.count', 2));
    assert.deepEqual(JSON.parse(memory.readFile(FILE)), { 'other.key': [true], 'probe.count': 2 });
  });

  test('writes nothing when nothing was set', async () => {
    const memory = createMemoryFileSystem('file');
    await session(memory);
    assert.throws(() => memory.readFile(FILE), { code: 'not-found' });
  });

  test('starts afresh from a file that cannot be used', async () => {
    for (const content of ['', '{', 'null', '[1]', '"text"', '7']) {
      const memory = createMemoryFileSystem('file');
      await session(memory, (service) => service.set('probe.count', 1));
      memory.writeFile(FILE, content);
      assert.equal(await session(memory, (service) => service.set('probe.count', 3)), undefined, content);
      assert.equal(await session(memory), 3, content);
    }
  });

  test('does not write over a file it could not read, and says so', async () => {
    const memory = createMemoryFileSystem('file');
    await session(memory, (service) => service.set('probe.count', 1));
    const before = memory.readFile(FILE);
    const read = memory.read.bind(memory);
    const large = `{"other.key":"${'x'.repeat(1024 * 1024)}"}`;
    for (const prepare of [
      () => {
        memory.read = () => Promise.reject(Object.assign(new Error('busy'), { name: 'FileError', code: 'busy' }));
        return before;
      },
      () => {
        memory.read = read;
        memory.writeFile(FILE, large);
        return large;
      },
    ]) {
      const content = prepare();
      const errors: Error[] = [];
      const found = await session(
        memory,
        (service) => service.set('probe.count', 2),
        (error) => errors.push(error),
      );
      assert.equal(found, undefined);
      assert.equal(memory.readFile(FILE), content);
      assert.deepEqual(
        errors.map((error) => error.message),
        ['the state is not saved: its file could not be read'],
      );
    }
  });
});
