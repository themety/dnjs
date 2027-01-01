// What only the real filesystem can do; the contract is tested in testing/filesystem.spec.ts.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLocalFileSystem } from '../filesystem.ts';

const unix = { skip: process.platform === 'win32' && 'needs POSIX permissions and pipes' };
/** Root ignores permissions. */
const unprivileged = { skip: unix.skip || (process.getuid?.() === 0 && 'runs as root') };

describe('local filesystem', () => {
  const local = createLocalFileSystem();

  test('lists names whose details cannot be read', unprivileged, () =>
    inDirectory(async (root) => {
      await fs.writeFile(join(root, 'file'), 'x');
      // Readable but not searchable: the names are visible, lstat on them is refused.
      await fs.chmod(root, 0o400);
      assert.deepEqual(await local.list(root), [{ name: 'file', type: 'file' }]);
      await assert.rejects(local.stat(join(root, 'file')), { code: 'permission' });
    }),
  );

  test('keeps the destination when the copy fails', unprivileged, () =>
    inDirectory(async (root) => {
      await fs.writeFile(join(root, 'secret'), 'new', { mode: 0 });
      await fs.writeFile(join(root, 'target'), 'old');
      await assert.rejects(local.copyFile(join(root, 'secret'), join(root, 'target'), { overwrite: true }), {
        code: 'permission',
      });
      assert.equal(await fs.readFile(join(root, 'target'), 'utf8'), 'old');
      assert.deepEqual((await fs.readdir(root)).toSorted(), ['secret', 'target']);
    }),
  );

  test('keeps the permissions of a copy', unix, () =>
    inDirectory(async (root) => {
      await fs.writeFile(join(root, 'script'), 'x');
      await fs.chmod(join(root, 'script'), 0o751);
      await local.copyFile(join(root, 'script'), join(root, 'copy'));
      assert.equal((await fs.stat(join(root, 'copy'))).mode & 0o777, 0o751);
    }),
  );

  test('refuses to copy a pipe instead of waiting for a writer', unix, () =>
    inDirectory(async (root) => {
      execFileSync('mkfifo', [join(root, 'pipe')]);
      assert.equal((await local.stat(join(root, 'pipe'))).type, 'other');
      await assert.rejects(local.copyFile(join(root, 'pipe'), join(root, 'copy')), { code: 'invalid' });
    }),
  );

  test('removing a directory junction or link leaves its target alone', () =>
    inDirectory(async (root) => {
      await fs.mkdir(join(root, 'dir'));
      await fs.writeFile(join(root, 'dir', 'file'), 'x');
      // A junction needs no privilege on Windows; elsewhere the kind is ignored.
      await fs.symlink(join(root, 'dir'), join(root, 'junction'), 'junction');
      const { type, linkTo } = await local.stat(join(root, 'junction'));
      assert.deepEqual([type, linkTo], ['symlink', 'directory']);
      await local.rename(join(root, 'junction'), join(root, 'moved'));
      await local.remove(join(root, 'moved'));
      assert.equal(await fs.readFile(join(root, 'dir', 'file'), 'utf8'), 'x');
    }));

  test('does not replace a read-only file on Windows', { skip: process.platform !== 'win32' && 'Windows only' }, () =>
    inDirectory(async (root) => {
      await fs.writeFile(join(root, 'new'), 'new');
      await fs.writeFile(join(root, 'locked'), 'old');
      await fs.chmod(join(root, 'locked'), 0o444);
      await assert.rejects(local.copyFile(join(root, 'new'), join(root, 'locked'), { overwrite: true }), {
        code: 'permission',
      });
      assert.equal(await fs.readFile(join(root, 'locked'), 'utf8'), 'old');
      assert.deepEqual((await fs.readdir(root)).toSorted(), ['locked', 'new']);
    }),
  );

  test(
    'tells apart names that are not UTF-8',
    { skip: process.platform === 'darwin' && 'macOS has no such names' },
    () =>
      inDirectory(async (root) => {
        // Half of a UTF-16 pair as bytes, which is no UTF-8, next to the character it is usually shown as.
        const invalid = Buffer.concat([Buffer.from(`${root}/a`), Buffer.from([0xed, 0xa0, 0x80])]);
        await fs.writeFile(invalid, 'bytes');
        await fs.writeFile(join(root, 'a\ufffd'), 'literal');
        const names = (await local.list(root)).map((entry) => entry.name).toSorted();
        assert.deepEqual(names, ['a\udced\udca0\udc80', 'a\ufffd']);
        const raw = local.join(root, 'a\udced\udca0\udc80');
        const uri = local.toUri(raw);
        assert.ok(uri.endsWith('/a%ED%A0%80'), uri);
        assert.equal(local.toPath(uri), raw);
        assert.equal((await local.stat(raw)).size, 5);
        await local.copyFile(raw, `${raw}.copy`);
        await local.rename(raw, `${raw}.moved`);
        await local.remove(`${raw}.moved`);
        await local.remove(`${raw}.copy`);
        assert.equal(await fs.readFile(join(root, 'a\ufffd'), 'utf8'), 'literal');
        assert.deepEqual(await fs.readdir(root), ['a\ufffd']);
      }),
  );

  test('never takes a name that no file can have for another one', () =>
    inDirectory(async (root) => {
      await fs.writeFile(join(root, 'a\ufffd'), 'keep');
      await fs.writeFile(join(root, 'new'), 'new');
      // Half of a pair would be written as U+FFFD; escaped bytes that spell text would name that text.
      for (const name of ['a\ud800', '\udcc3\udca9']) {
        await assert.rejects(local.copyFile(join(root, 'new'), join(root, name), { overwrite: true }), {
          code: 'invalid',
        });
      }
      assert.equal(await fs.readFile(join(root, 'a\ufffd'), 'utf8'), 'keep');
    }));

  test('closes only when no file is being written or copied, and begins none after that', () =>
    inDirectory(async (root) => {
      const driver = createLocalFileSystem();
      await fs.writeFile(join(root, 'source'), 'x'.repeat(1024 * 1024));
      await fs.writeFile(join(root, 'target'), 'old');
      let finished = 0;
      const count = () => {
        finished++;
      };
      void driver.copyFile(join(root, 'source'), join(root, 'target'), { overwrite: true }).then(count, count);
      void driver.write(join(root, 'written'), new Uint8Array(1024)).then(count, count);
      void driver.copyFile(join(root, 'missing'), join(root, 'copy')).then(count, count);
      await driver.close();
      assert.equal(finished, 3);
      assert.deepEqual((await fs.readdir(root)).toSorted(), ['source', 'target', 'written']);
      assert.equal((await fs.stat(join(root, 'target'))).size, 1024 * 1024);
      await assert.rejects(driver.write(join(root, 'target'), new Uint8Array(1)), { code: 'busy' });
      await assert.rejects(driver.copyFile(join(root, 'source'), join(root, 'late')), { code: 'busy' });
      assert.deepEqual((await fs.readdir(root)).toSorted(), ['source', 'target', 'written']);
      assert.equal((await fs.stat(join(root, 'target'))).size, 1024 * 1024);
    }));

  test('a second hard link of a file is not a place to rename it to', () =>
    inDirectory(async (root) => {
      await fs.writeFile(join(root, 'a'), 'x');
      await fs.link(join(root, 'a'), join(root, 'b'));
      await assert.rejects(local.rename(join(root, 'a'), join(root, 'b')), { code: 'exists' });
      await assert.rejects(local.copyFile(join(root, 'a'), join(root, 'b'), { overwrite: true }), {
        code: 'same-file',
      });
      await assert.rejects(local.rename(join(root, 'a'), join(root, 'b'), { overwrite: true }), { code: 'same-file' });
      assert.deepEqual((await fs.readdir(root)).toSorted(), ['a', 'b']);
    }));

  test(
    'hard links that differ only by case are two names',
    { skip: process.platform !== 'linux' && 'Linux only' },
    () =>
      inDirectory(async (root) => {
        await fs.writeFile(join(root, 'a'), 'x');
        await fs.link(join(root, 'a'), join(root, 'A'));
        await assert.rejects(local.rename(join(root, 'a'), join(root, 'A')), { code: 'exists' });
        await assert.rejects(local.rename(join(root, 'a'), join(root, 'A'), { overwrite: true }), {
          code: 'same-file',
        });
      }),
  );

  test('an unreadable source is named, not the destination', unprivileged, () =>
    inDirectory(async (root) => {
      await fs.writeFile(join(root, 'secret'), 'x', { mode: 0 });
      await assert.rejects(local.copyFile(join(root, 'secret'), join(root, 'copy')), {
        code: 'permission',
        path: join(root, 'secret'),
      });
    }),
  );
});

async function inDirectory(body: (root: string) => Promise<void>) {
  const root = await fs.mkdtemp(join(tmpdir(), 'dnjs-local-'));
  try {
    await body(root);
  } finally {
    await fs.chmod(root, 0o700);
    await fs.rm(root, { recursive: true, force: true });
  }
}
