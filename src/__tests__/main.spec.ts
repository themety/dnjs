import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('--version reports the package version', () => {
  const { version }: { version: string } = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
  );
  const main = fileURLToPath(new URL('../main.ts', import.meta.url));

  assert.equal(execFileSync(process.execPath, [main, '--version'], { encoding: 'utf8' }), `dnjs ${version}\n`);
});
