import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { runShell } from '../shell.ts';

const running = new AbortController().signal;

describe('shell', () => {
  test('says nothing after success, and how a failed command ended', async () => {
    assert.equal(await runShell('exit 0', tmpdir(), running), undefined);
    assert.equal(await runShell('exit 3', tmpdir(), running), 'Exit code 3');
  });

  test('ends the command when the application quits', { skip: process.platform === 'win32' }, async () => {
    const quitting = new AbortController();
    const done = runShell('exec sleep 30', tmpdir(), quitting.signal);
    quitting.abort();
    assert.match((await done) ?? '', /abort/i);
  });

  // Windows has no signals.
  test(
    'names the signal that ended a command, but not the one of Ctrl+C',
    { skip: process.platform === 'win32' },
    async () => {
      assert.equal(await runShell('kill -TERM $$', tmpdir(), running), 'Terminated by SIGTERM');
      assert.equal(await runShell('kill -INT $$', tmpdir(), running), undefined);
    },
  );

  test('says why a command cannot start', async () => {
    const said = await runShell('exit 0', join(tmpdir(), 'dnjs-no-such-directory'), running);
    assert.match(said ?? '', /ENOENT/);
  });
});
