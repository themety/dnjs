import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { describe, test } from 'node:test';

/** Runs `run([plugin])` in its own process; `plugin` is the body of an object literal. */
async function runPlugin(plugin: string, signal?: NodeJS.Signals) {
  const script = `
    import { run } from ${JSON.stringify(new URL('../run.ts', import.meta.url).href)};
    const say = (text) => process.stdout.write(text + '\\n');
    run([{ id: 'probe', ${plugin} }]);
  `;
  const child = spawn(process.execPath, ['--input-type=module', '-e', script], { timeout: 10_000 });
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => {
    out += String(chunk);
    if (signal && out.includes('ready')) child.kill(signal);
  });
  child.stderr.on('data', (chunk) => {
    err += String(chunk);
  });
  const code = await new Promise((resolve) => child.on('close', resolve));
  return {
    code,
    out,
    err,
  };
}

const DEACTIVATE = `deactivate: () => say('restored')`;

/** A plugin that is sent `signal` again while it takes its time to deactivate. */
const slowToLeave = (signal: NodeJS.Signals) => `
  activate() { setInterval(() => {}, 1000); say('ready'); },
  async deactivate() {
    process.kill(process.pid, '${signal}');
    await new Promise((resolve) => setTimeout(resolve, 100));
    say('restored');
  }`;

describe('run', () => {
  test('deactivates when nothing is left to wait for', async () => {
    assert.deepEqual(await runPlugin(`activate() {}, ${DEACTIVATE}`), {
      code: 0,
      out: 'restored\n',
      err: '',
    });
  });

  test('app.exit() ends the process although a plugin left a timer behind', async () => {
    const result = await runPlugin(`
      activate(app) {
        setInterval(() => {}, 1000);
        app.events.on('app.started', () => app.exit());
      },
      ${DEACTIVATE}`);
    assert.deepEqual(result, {
      code: 0,
      out: 'restored\n',
      err: '',
    });
  });

  test('a failed activation exits with 1 and prints the cause', async () => {
    const result = await runPlugin(`activate() { throw new Error('no terminal'); }`);
    assert.equal(result.code, 1);
    assert.match(result.err, /plugin "probe" failed to activate[\s\S]*no terminal/);
  });

  test('an activation that can never finish is an error, not a silent exit', async () => {
    const result = await runPlugin(`activate: () => new Promise(() => {})`);
    assert.equal(result.code, 1);
    assert.match(result.err, /startup did not finish/);
  });

  test('an uncaught error deactivates first, then prints and exits with 1', async () => {
    const result = await runPlugin(`
      activate() { setTimeout(() => { throw new Error('late'); }); setInterval(() => {}, 1000); },
      ${DEACTIVATE}`);
    assert.equal(result.code, 1);
    assert.equal(result.out, 'restored\n');
    assert.match(result.err, /late/);
  });

  test('an unhandled rejection is fatal in the same way', async () => {
    const result = await runPlugin(`
      activate() { setTimeout(() => void Promise.reject(new Error('dropped'))); setInterval(() => {}, 1000); },
      ${DEACTIVATE}`);
    assert.equal(result.code, 1);
    assert.equal(result.out, 'restored\n');
    assert.match(result.err, /dropped/);
  });

  // Windows has no signals to send: kill() terminates the process.
  const unix = { skip: process.platform === 'win32' };

  for (const [signal, code] of [
    ['SIGTERM', 143],
    ['SIGQUIT', 131],
  ] as const) {
    test(`${signal} deactivates without asking canExit`, unix, async () => {
      const result = await runPlugin(
        `activate() { setInterval(() => {}, 1000); say('ready'); }, canExit: () => false, ${DEACTIVATE}`,
        signal,
      );
      assert.deepEqual(result, {
        code,
        out: 'ready\nrestored\n',
        err: '',
      });
    });
  }

  test('a second SIGHUP, as a closed terminal sends, does not cut the deactivation short', unix, async () => {
    assert.deepEqual(await runPlugin(slowToLeave('SIGHUP'), 'SIGHUP'), {
      code: 129,
      out: 'ready\nrestored\n',
      err: '',
    });
  });

  test('a second SIGTERM does not wait for a plugin', unix, async () => {
    assert.deepEqual(await runPlugin(slowToLeave('SIGTERM'), 'SIGTERM'), {
      code: 143,
      out: 'ready\n',
      err: '',
    });
  });

  for (const signal of ['SIGINT', 'SIGQUIT'] as const) {
    test(`${signal} is ignored while a plugin holds it for a child process`, unix, async () => {
      const result = await runPlugin(
        `activate(app) {
          const release = app.holdInterrupt();
          setInterval(() => {}, 1000);
          app.events.on('app.started', () => {
            say('ready');
            setTimeout(() => { say('still running'); release(); app.exit(); }, 300);
          });
        }, ${DEACTIVATE}`,
        signal,
      );
      assert.deepEqual(result, {
        code: 0,
        out: 'ready\nstill running\nrestored\n',
        err: '',
      });
    });
  }

  test('errors nobody showed are printed at exit', async () => {
    const result = await runPlugin(`
      activate(app) { app.events.on('app.started', () => app.commands.execute('nothing')); },
      ${DEACTIVATE}`);
    assert.equal(result.code, 0);
    assert.match(result.err, /unknown command: nothing/);
  });
});
