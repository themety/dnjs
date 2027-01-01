import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { App } from 'dnjs-app/app';
import { noop, started } from './support.ts';

describe('commands', () => {
  test('commands run by id, with their argument', async () => {
    const { app } = await started();
    const seen: string[] = [];
    const unregister = app.commands.register('test.open', (path) => void seen.push(path));
    assert.throws(() => app.commands.register('test.open', () => {}), /already registered/);
    await app.commands.execute('test.open', '/tmp');
    unregister();
    app.commands.register('test.open', (path) => void seen.push(`new ${path}`));
    unregister(); // a stale handle must not remove the new command
    await app.commands.execute('test.open', '/home');
    assert.deepEqual(seen, ['/tmp', 'new /home']);
  });

  test('a stale handle keeps a command registered again with the same function', async () => {
    const { app, reported } = await started();
    const stale = app.commands.register('test.ping', noop);
    stale();
    app.commands.register('test.ping', noop);
    stale();
    await app.commands.execute('test.ping');
    assert.deepEqual(reported, []);
  });

  test('execute never rejects: failures and unknown ids are reported', async () => {
    const { app, reported } = await started();
    await app.commands.execute('test.ping');
    app.commands.register('test.ping', () => Promise.reject(new Error('no')));
    await app.commands.execute('test.ping');
    assert.deepEqual(reported, ['unknown command: test.ping', 'no']);
  });

  test('a thrown value that cannot be stringified is still reported', async () => {
    const { app, reported } = await started();
    const odd: unknown = Object.create(null);
    app.commands.register('test.ping', () => {
      throw odd;
    });
    await app.commands.execute('test.ping');
    assert.equal(reported.length, 1);
  });
});

/** Checked by the compiler, never called. */
export function typeErrors(app: App): void {
  // @ts-expect-error missing command argument
  void app.commands.execute('test.open');
  // @ts-expect-error the command takes no argument
  void app.commands.execute('test.ping', 'x');
}
