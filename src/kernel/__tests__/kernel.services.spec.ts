import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { App, Plugin } from 'dnjs-app/app';
import { createKernel } from '../kernel.ts';
import { noop, started } from './support.ts';

describe('services', () => {
  test('are properties of the app once provided', async () => {
    const { app } = await started();
    assert.throws(() => app.testGreeter, { message: 'service not provided: testGreeter' });
    app.provide('testGreeter', { greet: () => 'hi' });
    assert.equal(app.testGreeter.greet(), 'hi');
    assert.throws(() => app.provide('testGreeter', { greet: () => 'again' }), /not available/);
    assert.equal(await Promise.resolve(app), app);
  });

  test('cannot take the name of an app member or a reserved name', async () => {
    const { app } = await started();
    for (const name of ['events', 'commands', 'log', 'exit', 'provide', 'plugins', 'then', 'toString']) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- deliberately outside the declared names
      assert.throws(() => app.provide(name as 'testGreeter', { greet: () => '' }), /not available/, name);
    }
  });

  test('cannot be replaced by assignment', async () => {
    const { app } = await started();
    app.provide('testGreeter', { greet: () => 'hi' });
    assert.throws(() => Object.assign(app, { testGreeter: undefined }), TypeError);
    assert.throws(() => Object.defineProperty(app, 'events', { value: {} }), TypeError);
    assert.throws(() => Object.defineProperty(app, 'testOther', { value: {} }), TypeError);
    assert.equal(Reflect.deleteProperty(app, 'log'), false);
    assert.equal(Reflect.setPrototypeOf(app, { testOther: {} }), false);
    assert.equal(Reflect.preventExtensions(app), false);
    for (const part of [app.events, app.commands, app.log]) {
      assert.throws(
        () =>
          Object.assign(part, {
            emit: noop,
            execute: noop,
            info: noop,
          }),
        TypeError,
      );
    }
  });

  test('a wrong start order fails at startup with the service name', async () => {
    const consumer: Plugin = { id: 'consumer', activate: (app) => assert.ok(app.testGreeter) };
    const host = createKernel([consumer], assert.fail);
    await assert.rejects(host.start(), (error: Error) => {
      assert.ok(error.cause instanceof Error);
      assert.equal(error.cause.message, 'service not provided: testGreeter');
      return true;
    });
  });
});

/** Checked by the compiler, never called. */
export function typeErrors(app: App): void {
  // @ts-expect-error wrong service implementation
  app.provide('testGreeter', {});
  // @ts-expect-error unknown service
  app.provide('nothing', {});
}

describe('interrupt holds', () => {
  test('SIGINT is held until every hold is released, each release counting once', async () => {
    const { app, host } = await started();
    const first = app.holdInterrupt();
    const second = app.holdInterrupt();
    first();
    first();
    assert.equal(host.interruptHeld(), true);
    second();
    assert.equal(host.interruptHeld(), false);
  });
});
