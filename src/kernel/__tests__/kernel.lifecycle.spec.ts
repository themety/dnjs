import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { App, Plugin } from 'dnjs-app/app';
import { createKernel } from '../kernel.ts';
import { recorded, settle, started } from './support.ts';

describe('lifecycle', () => {
  test('activates in order, announces app.started once all are up, deactivates in reverse', async () => {
    const journal: string[] = [];
    const first = recorded(journal, 'a', {
      async activate(app) {
        app.events.on('app.started', () => void journal.push('started'));
        await settle();
        journal.push('+a');
      },
    });
    const host = createKernel([first, recorded(journal, 'b')], assert.fail);
    await host.start();
    await host.shutdown();
    await host.shutdown();
    await host.stopped;
    assert.deepEqual(journal, ['+a', '+b', 'started', '-b', '-a']);
  });

  test('a failing activation deactivates the activated plugins only and names the culprit', async () => {
    const journal: string[] = [];
    const broken = recorded(journal, 'b', {
      activate: () => {
        throw new Error('boom');
      },
    });
    const host = createKernel([recorded(journal, 'a'), broken, recorded(journal, 'c')], assert.fail);
    await assert.rejects(host.start(), { message: 'plugin "b" failed to activate' });
    assert.deepEqual(journal, ['+a', '-a']);
    await host.stopped;
  });

  test('rejects duplicate plugin ids before activating anything', async () => {
    const journal: string[] = [];
    const host = createKernel([recorded(journal, 'a'), recorded(journal, 'a')], assert.fail);
    await assert.rejects(host.start(), /not unique/);
    assert.deepEqual(journal, []);
  });

  test('a failing deactivate is reported and does not stop the others', async () => {
    const journal: string[] = [];
    const broken = recorded(journal, 'b', { deactivate: () => Promise.reject(new Error('stuck')) });
    const { host, unreported } = await started([recorded(journal, 'a'), broken]);
    await host.shutdown();
    assert.deepEqual(journal, ['+a', '+b', '-a']);
    assert.deepEqual(unreported, ['stuck']);
  });

  test('exit requested during activation stops there, without deadlock or app.started', async () => {
    const journal: string[] = [];
    const quitter = recorded(journal, 'a', {
      async activate(app) {
        journal.push('+a');
        app.events.on('app.started', () => void journal.push('started'));
        await app.exit();
      },
    });
    const host = createKernel([quitter, recorded(journal, 'b')], assert.fail);
    await host.start();
    await host.stopped;
    assert.deepEqual(journal, ['+a', '-a']);
  });

  test('canExit can cancel an exit, shutdown does not ask', async () => {
    const journal: string[] = [];
    let allowed = false;
    const guardian = recorded(journal, 'a', { canExit: () => allowed });
    const { host, app } = await started([guardian]);
    await app.exit();
    assert.deepEqual(journal, ['+a']);
    allowed = true;
    await app.exit();
    assert.deepEqual(journal, ['+a', '-a']);

    const forced: string[] = [];
    const other = await started([recorded(forced, 'a', { canExit: () => false })]);
    await other.host.shutdown();
    assert.deepEqual(forced, ['+a', '-a']);
    await host.stopped;
  });

  test('a second exit is ignored while the first one is asking', async () => {
    let asked = 0;
    const answer = Promise.withResolvers<boolean>();
    const journal: string[] = [];
    const guardian = recorded(journal, 'a', {
      canExit: () => {
        asked++;
        return answer.promise;
      },
    });
    const { app } = await started([guardian]);
    const first = app.exit();
    await app.exit();
    answer.resolve(true);
    await first;
    assert.equal(asked, 1);
    assert.deepEqual(journal, ['+a', '-a']);
  });

  test('exit() from deactivate does not wait for itself', async () => {
    let app!: App;
    const plugin: Plugin = {
      id: 'a',
      activate: (value) => {
        app = value;
      },
      deactivate: () => app.exit(),
    };
    const host = createKernel([plugin], assert.fail);
    await host.start();
    await host.shutdown();
  });

  test('a shutdown during a pending canExit asks nobody else', async () => {
    const answer = Promise.withResolvers<boolean>();
    const journal: string[] = [];
    const second = recorded(journal, 'b', { canExit: () => answer.promise });
    const first = recorded(journal, 'a', { canExit: () => journal.push('asked a') > 0 });
    const { host, app } = await started([first, second]);
    const exit = app.exit();
    await host.shutdown();
    answer.resolve(true);
    await exit;
    assert.deepEqual(journal, ['+a', '+b', '-b', '-a']);
  });

  test('a failing canExit is reported and does not trap the user', async () => {
    const journal: string[] = [];
    const broken = recorded(journal, 'a', {
      canExit: () => {
        throw new Error('dialog broke');
      },
    });
    const { app, reported } = await started([broken]);
    await app.exit();
    assert.deepEqual(reported, ['dialog broke']);
    assert.deepEqual(journal, ['+a', '-a']);
  });
});
