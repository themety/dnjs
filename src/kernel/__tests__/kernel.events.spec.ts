import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { App, LogRecord, Plugin } from 'dnjs-app/app';
import { createKernel } from '../kernel.ts';
import { settle, started } from './support.ts';

describe('events', () => {
  test('events reach every subscriber until it unsubscribes', async () => {
    const { app } = await started();
    const seen: string[] = [];
    const off = app.events.on('test.changed', ({ path }) => void seen.push(`1${path}`));
    app.events.on('test.changed', ({ path }) => void seen.push(`2${path}`));
    app.events.emit('test.changed', { path: 'a' });
    off();
    app.events.emit('test.changed', { path: 'b' });
    assert.deepEqual(seen, ['1a', '2a', '2b']);
  });

  test('a throwing or rejecting listener is reported and the rest still run', async () => {
    const { app, reported } = await started();
    const seen: string[] = [];
    app.events.on('test.changed', () => {
      throw new Error('sync');
    });
    app.events.on('test.changed', () => Promise.reject(new Error('async')));
    app.events.on('test.changed', ({ path }) => void seen.push(path));
    app.events.emit('test.changed', { path: 'a' });
    await settle();
    assert.deepEqual(seen, ['a']);
    assert.deepEqual(reported, ['sync', 'async']);
  });

  test('log records reach subscribers', async () => {
    const { app } = await started();
    const records: LogRecord[] = [];
    const cause = new Error('disk');
    app.events.on('app.log', (record) => void records.push(record));
    app.log.warn('copy failed', cause);
    assert.deepEqual(records, [
      {
        level: 'warn',
        message: 'copy failed',
        error: cause,
      },
    ]);
  });

  test('errors nobody can show go to the host', async () => {
    const unreported: string[] = [];
    const plugin: Plugin = {
      id: 'a',
      activate(app) {
        app.events.on('app.started', () => {
          throw new Error('no listener yet');
        });
      },
    };
    await createKernel([plugin], (error) => unreported.push(error.message)).start();
    await settle();
    assert.deepEqual(unreported, ['no listener yet']);
  });

  test('errors caused by an error listener go to the host instead of looping', async () => {
    const { app, unreported } = await started();
    let calls = 0;
    app.events.on('app.error', () => {
      calls++;
      return app.commands.execute('test.ping'); // not registered
    });
    app.events.on('app.log', () => {
      throw new Error('log file full');
    });
    app.events.on('app.error', () => app.log.error('copy failed'));
    app.events.emit('test.changed', { path: '' });
    await app.commands.execute('test.open', '/');
    await settle();
    assert.equal(calls, 1);
    assert.deepEqual(unreported, ['unknown command: test.ping', 'log file full']);
  });

  test('an app.error emitted by a plugin without subscribers goes to the host once', async () => {
    const unreported: string[] = [];
    const plugin: Plugin = {
      id: 'a',
      activate: (app) => app.events.emit('app.error', new Error('early')),
    };
    await createKernel([plugin], (error) => unreported.push(error.message)).start();
    assert.deepEqual(unreported, ['early']);
  });

  test('a failing error listener does not recurse', async () => {
    const { app, unreported } = await started();
    app.events.on('app.error', () => {
      throw new Error('display broke');
    });
    app.events.emit('app.error', new Error('original'));
    await settle();
    assert.deepEqual(unreported, ['display broke']);
  });
});

/** Checked by the compiler, never called. */
export function typeErrors(app: App): void {
  // @ts-expect-error payload of another event
  app.events.emit('test.changed', new Error('x'));
  // @ts-expect-error only the app announces the start
  app.events.emit('app.started');
  // @ts-expect-error missing payload
  app.events.emit('test.changed');
}
