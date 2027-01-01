// One contract, two implementations: what holds for the local filesystem holds for the in-memory one.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as disk from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Plugin } from 'dnjs-app/app';
import type { FileErrorCode, FileSystemDriver, FileSystems } from 'dnjs-app/plugins/filesystems/contract';
import { createKernel } from '../kernel/kernel.ts';
import { createFileSystems } from '../plugins/filesystems/filesystems.ts';
import { filesystems } from '../plugins/filesystems/index.ts';
import { createLocalFileSystem } from '../plugins/local-fs/filesystem.ts';
import { localFs } from '../plugins/local-fs/index.ts';
import { createMemoryFileSystem } from './memory-fs.ts';

interface Sandbox {
  fs: FileSystems;
  /** The URI of an empty directory. */
  root: string;
  /** The driver's own path of a URI, as a link stores it. */
  native: (uri: string) => string;
  write: (path: string, content: string, modified?: Date) => Promise<void>;
  makeExecutable: (path: string) => Promise<void>;
  read: (path: string) => Promise<string>;
  dispose: () => Promise<void>;
}

/** Windows lets only privileged users create symlinks. */
const noLinks = await disk.symlink('target', join(tmpdir(), `dnjs-probe-${process.pid}`)).then(
  () => disk.unlink(join(tmpdir(), `dnjs-probe-${process.pid}`)).then(() => false),
  () => 'symlinks cannot be created here',
);

const windows = process.platform === 'win32';

const implementations: [string, () => Promise<Sandbox>][] = [
  [
    'local',
    async () => {
      const directory = await disk.mkdtemp(join(tmpdir(), 'dnjs-fs-'));
      const driver = createLocalFileSystem();
      const native = (uri: string) => driver.toPath(uri);
      return {
        fs: registered(driver),
        root: driver.toUri(directory),
        native,
        async write(uri, content, modified) {
          await disk.writeFile(native(uri), content);
          if (modified) {
            await disk.utimes(native(uri), modified, modified);
          }
        },
        read: (uri) => disk.readFile(native(uri), 'utf8'),
        makeExecutable: (uri) => disk.chmod(native(uri), 0o755),
        dispose: () => disk.rm(directory, { recursive: true, force: true }),
      };
    },
  ],
  [
    'memory',
    async () => {
      const memory = createMemoryFileSystem();
      await memory.createDirectory('/sandbox');
      const native = (uri: string) => memory.toPath(uri);
      return {
        fs: registered(memory),
        root: memory.toUri('/sandbox'),
        native,
        write: async (uri, content, modified) => memory.writeFile(native(uri), content, modified),
        read: async (uri) => memory.readFile(native(uri)),
        makeExecutable: async (uri) => memory.makeExecutable(native(uri)),
        dispose: async () => {},
      };
    },
  ],
];

for (const [implementation, create] of implementations) {
  describe(`${implementation} filesystem`, () => {
    const inSandbox = sandboxed(create);
    /** The in-memory filesystem has links everywhere. */
    const skip = implementation === 'local' && noLinks;

    test(
      'lists names with type, size and date',
      inSandbox(async ({ fs, root, write }, at) => {
        const modified = new Date('2001-02-03T04:05:06Z');
        await write(at('привет.txt'), 'abc', modified);
        await fs.createDirectory(at('sub'));
        const entries = (await fs.list(root)).toSorted((a, b) => a.name.localeCompare(b.name));
        assert.deepEqual(
          entries.map(({ name, type }) => [name, type]),
          [
            ['sub', 'directory'],
            ['привет.txt', 'file'],
          ],
        );
        assert.equal(entries[1]?.size, 3);
        assert.deepEqual(entries[1]?.modified, modified);
        assert.deepEqual((await fs.stat(at('привет.txt'))).modified, modified);
      }),
    );

    test(
      'tells what can be run, also through a link and after a copy',
      { skip: windows },
      inSandbox(async ({ fs, root, native, write, makeExecutable }, at) => {
        await write(at('plain'), 'x');
        await write(at('tool'), 'x');
        await makeExecutable(at('tool'));
        await fs.createDirectory(at('dir'));
        await fs.createLink(at('link'), native(at('tool')));
        await fs.copyFile(at('tool'), at('copy'));
        await fs.write(at('link'), Buffer.from('new content'));
        const listed = await fs.list(root);
        const runnable = listed.filter((entry) => entry.executable).map((entry) => entry.name);
        assert.deepEqual(runnable.toSorted(), ['copy', 'link', 'tool']);
        assert.equal((await fs.stat(at('link'))).executable, true);
      }),
    );

    test(
      'reports what went wrong with a portable code',
      inSandbox(async ({ fs, write }, at) => {
        await write(at('file'), 'x');
        await fs.createDirectory(at('full'));
        await write(at('full', 'inner'), 'x');
        await rejects(fs.list(at('missing')), 'not-found');
        await rejects(fs.stat(at('missing')), 'not-found');
        await rejects(fs.list(at('file')), 'not-directory');
        await rejects(fs.createDirectory(at('file')), 'exists');
        await rejects(fs.createDirectory(at('missing', 'sub')), 'not-found');
        await rejects(fs.remove(at('full')), 'not-empty');
        await rejects(fs.readLink(at('file')), 'invalid');
      }),
    );

    test(
      'removes a file and an empty directory',
      inSandbox(async ({ fs, root, write }, at) => {
        await write(at('file'), 'x');
        await fs.createDirectory(at('empty'));
        await fs.remove(at('file'));
        await fs.remove(at('empty'));
        assert.deepEqual(await fs.list(root), []);
      }),
    );

    test(
      'renames a directory with its content, not into itself',
      inSandbox(async ({ fs, read, write }, at) => {
        await fs.createDirectory(at('a'));
        await write(at('a', 'file'), 'x');
        await rejects(fs.rename(at('a'), at('a', 'b')), 'invalid');
        await fs.rename(at('a'), at('b'));
        assert.equal(await read(at('b', 'file')), 'x');
        await rejects(fs.stat(at('a')), 'not-found');
      }),
    );

    test(
      'renames over something only when asked, and never over a directory',
      inSandbox(async ({ fs, read, write }, at) => {
        await write(at('a'), 'A');
        await write(at('b'), 'B');
        await fs.createDirectory(at('dir'));
        await fs.createDirectory(at('other'));
        await rejects(fs.rename(at('a'), at('b')), 'exists');
        await rejects(fs.rename(at('a'), at('dir'), { overwrite: true }), 'exists');
        await rejects(fs.rename(at('dir'), at('other'), { overwrite: true }), 'exists');
        await rejects(fs.rename(at('dir'), at('b'), { overwrite: true }), 'exists');
        assert.equal(await read(at('b')), 'B');
        await fs.rename(at('a'), at('b'), { overwrite: true });
        assert.equal(await read(at('b')), 'A');
      }),
    );

    test(
      'changes only the case of a name',
      inSandbox(async ({ fs, root, write }, at) => {
        await write(at('a.txt'), 'x');
        await fs.rename(at('a.txt'), at('A.txt'));
        await fs.rename(at('A.txt'), at('A.txt'));
        assert.deepEqual(
          (await fs.list(root)).map((entry) => entry.name),
          ['A.txt'],
        );
      }),
    );

    test(
      'copies a file with its date',
      inSandbox(async ({ fs, read, write }, at) => {
        const modified = new Date('2001-02-03T04:05:06Z');
        await write(at('a'), 'A', modified);
        await fs.copyFile(at('a'), at('b'));
        assert.equal(await read(at('b')), 'A');
        assert.deepEqual((await fs.stat(at('b'))).modified, modified);
        await rejects(fs.copyFile(at('missing'), at('c')), 'not-found');
        await rejects(fs.copyFile(at('a'), at('missing', 'c')), 'not-found');
      }),
    );

    test(
      'copies over a file only when asked, leaving nothing else behind',
      inSandbox(async ({ fs, root, read, write }, at) => {
        await write(at('a'), 'A');
        await write(at('b'), 'B');
        await fs.createDirectory(at('dir'));
        await rejects(fs.copyFile(at('a'), at('b')), 'exists');
        await rejects(fs.copyFile(at('a'), at('dir'), { overwrite: true }), 'is-directory');
        await rejects(fs.copyFile(at('dir'), at('b'), { overwrite: true }), 'is-directory');
        assert.equal(await read(at('b')), 'B');
        await fs.copyFile(at('a'), at('b'), { overwrite: true });
        assert.equal(await read(at('b')), 'A');
        assert.equal((await fs.list(root)).length, 3);
      }),
    );

    test(
      'never copies a file onto itself',
      inSandbox(async ({ fs, read, write }, at) => {
        await write(at('a'), 'A');
        await rejects(fs.copyFile(at('a'), at('a')), 'exists');
        await rejects(fs.copyFile(at('a'), at('a'), { overwrite: true }), 'same-file');
        assert.equal(await read(at('a')), 'A');
      }),
    );

    test(
      'takes a symlink as itself to stat, rename and remove',
      { skip },
      inSandbox(async ({ fs, root, native, read, write }, at) => {
        await fs.createDirectory(at('dir'));
        await write(at('dir', 'file'), 'x');
        await fs.createLink(at('link'), native(at('dir')), 'directory');
        await fs.createLink(at('broken'), native(at('nowhere')));
        const link = await fs.stat(at('link'));
        assert.deepEqual([link.type, link.linkTo], ['symlink', 'directory']);
        const listed = (await fs.list(root)).find((entry) => entry.name === 'broken');
        assert.deepEqual([listed?.type, listed?.linkTo], ['symlink', undefined]);
        assert.equal(await fs.readLink(at('link')), native(at('dir')));
        assert.equal((await fs.list(at('link'))).length, 1);
        await fs.rename(at('link'), at('moved'));
        await fs.remove(at('moved'));
        await fs.remove(at('broken'));
        assert.equal(await read(at('dir', 'file')), 'x');
      }),
    );

    test(
      'copying over a link replaces the link, not what it leads to',
      { skip },
      inSandbox(async ({ fs, native, read, write }, at) => {
        await write(at('a'), 'A');
        await write(at('precious'), 'P');
        await fs.createLink(at('link'), native(at('precious')));
        await rejects(fs.copyFile(at('a'), at('link')), 'exists');
        await fs.copyFile(at('a'), at('link'), { overwrite: true });
        assert.equal(await read(at('precious')), 'P');
        assert.equal((await fs.stat(at('link'))).type, 'file');
      }),
    );

    test(
      'a link and its target are the same file for a copy',
      { skip },
      inSandbox(async ({ fs, native, read, write }, at) => {
        await write(at('a'), 'A');
        await fs.createLink(at('link'), native(at('a')));
        await rejects(fs.copyFile(at('link'), at('a'), { overwrite: true }), 'same-file');
        await rejects(fs.copyFile(at('link'), at('link'), { overwrite: true }), 'same-file');
        assert.equal(await read(at('a')), 'A');
      }),
    );

    test(
      'never renames a link over what it leads to',
      { skip },
      inSandbox(async ({ fs, native, read, write }, at) => {
        await write(at('a'), 'A');
        await fs.createLink(at('link'), native(at('a')));
        await rejects(fs.rename(at('link'), at('a')), 'exists');
        await rejects(fs.rename(at('link'), at('a'), { overwrite: true }), 'same-file');
        assert.equal(await read(at('a')), 'A');
      }),
    );

    test(
      'names the destination when that side fails',
      inSandbox(async ({ fs, write }, at) => {
        await write(at('a'), 'A');
        const to = at('missing', 'b');
        await assert.rejects(fs.copyFile(at('a'), to), { code: 'not-found', path: to });
        await assert.rejects(fs.rename(at('a'), to), { code: 'not-found', path: to });
        await rejects(fs.rename(fs.parent(at('a')) ?? '', at('inside')), 'invalid');
      }),
    );

    test(
      'keeps every character of a name through a URI',
      inSandbox(async ({ fs, root, read, write }, at) => {
        // Windows allows no `?` in a name.
        const name = 'a b #% %41 я.txt';
        await write(at(name), 'x');
        const [entry] = await fs.list(root);
        assert.equal(entry?.name, name);
        assert.equal(fs.name(at(name)), name);
        assert.equal(await read(at(name)), 'x');
        assert.doesNotMatch(at(name), /[ #я]/);
        assert.equal(fs.resolve(root, at(name)), at(name));
        assert.equal(fs.resolve(root, name), at(name));
        assert.ok(fs.display(at(name)).endsWith(name));
      }),
    );

    test(
      'joins one name only',
      inSandbox(async ({ fs, root }, at) => {
        for (const name of ['', '.', '..', '../x', 'a/b', 'a/']) {
          assert.throws(() => fs.join(at('dir'), name), { code: 'invalid' }, name);
        }
        assert.equal(fs.resolve(root, 'dir/../x'), at('x'));
        // `..` is taken as written, so nothing has to exist on the way.
        assert.equal((await fs.stat(`${at('missing')}/..`)).type, 'directory');
      }),
    );

    test(
      'blames the destination when its parent is a file',
      inSandbox(async ({ fs, write }, at) => {
        await write(at('a'), 'A');
        await write(at('file'), 'x');
        const to = `${at('file')}/child`;
        await assert.rejects(fs.rename(at('a'), to), { code: 'not-directory', path: to });
        await assert.rejects(fs.copyFile(at('a'), to), { path: to });
      }),
    );

    test(
      'takes paths apart and puts them together',
      inSandbox(async ({ fs, root }, at) => {
        const [top] = await fs.roots();
        assert.ok(top);
        assert.equal(fs.parent(top), undefined);
        assert.equal(fs.name(top), '');
        assert.equal(fs.name(at('x')), 'x');
        assert.equal(fs.parent(at('x')), root);
        assert.equal(fs.resolve(at('x'), '..'), root);
        assert.equal(fs.resolve(root, at('y')), at('y'));
      }),
    );
  });
}

describe('filesystems', () => {
  for (const [implementation, create] of implementations) {
    test(`${implementation}: read gives the bytes of a part of a file, fewer only at its end`, async () => {
      const { fs, root, write, dispose } = await create();
      const file = fs.join(root, 'file');
      await write(file, 'abcdé');
      const text = async (offset: number, length: number) =>
        Buffer.from(await fs.read(file, offset, length)).toString('latin1');
      assert.equal(await text(0, 3), 'abc');
      // Bytes, not characters.
      assert.equal(await text(3, 100), 'd\u00c3\u00a9');
      assert.equal(await text(6, 10), '');
      await assert.rejects(fs.read(root, 0, 1), { name: 'FileError', code: 'is-directory' });
      await assert.rejects(fs.read(fs.join(root, 'no'), 0, 1), { name: 'FileError', code: 'not-found' });
      await dispose();
    });
  }

  for (const [implementation, create] of implementations) {
    test(`${implementation}: write replaces the content or makes the file, and nothing else`, async () => {
      const { fs, root, write, read, dispose } = await create();
      const file = fs.join(root, 'file');
      await write(file, 'a long old content');
      await fs.write(file, Buffer.from('new é'));
      assert.equal(await read(file), 'new é');
      await fs.write(fs.join(root, 'made'), Buffer.from(''));
      assert.equal(await read(fs.join(root, 'made')), '');
      // No temporary file stays behind.
      assert.deepEqual((await fs.list(root)).map(({ name }) => name).toSorted(), ['file', 'made']);
      await assert.rejects(fs.write(root, Buffer.from('x')), { name: 'FileError', code: 'is-directory' });
      await assert.rejects(fs.write(fs.join(fs.join(root, 'no'), 'file'), Buffer.from('x')), {
        name: 'FileError',
        code: 'not-found',
      });
      await dispose();
    });

    test(`${implementation}: write goes through a link, not over it`, { skip: noLinks }, async () => {
      const { fs, root, native, write, read, dispose } = await create();
      const file = fs.join(root, 'file');
      const link = fs.join(root, 'link');
      const broken = fs.join(root, 'broken');
      await write(file, 'old');
      await fs.createLink(link, native(file));
      await fs.write(link, Buffer.from('new'));
      assert.equal(await read(file), 'new');
      assert.equal((await fs.stat(link)).type, 'symlink');
      await fs.createLink(broken, native(fs.join(root, 'nothing')));
      await assert.rejects(fs.write(broken, Buffer.from('x')), { name: 'FileError', code: 'exists' });
      assert.equal((await fs.stat(broken)).type, 'symlink');
      await dispose();
    });
  }

  /** Root may write anything. */
  const unrestricted = windows || process.getuid?.() === 0;

  test('local: write keeps permissions and hard links', { skip: windows }, async () => {
    const [, create] = implementations[0]!;
    const { fs, root, native, write, read, dispose } = await create();
    const [file, other] = [fs.join(root, 'file'), fs.join(root, 'other')];
    await write(file, 'old');
    await disk.chmod(native(file), 0o751);
    await fs.write(file, Buffer.from('new'));
    assert.equal((await disk.stat(native(file))).mode & 0o7777, 0o751);
    await disk.link(native(file), native(other));
    const { ino } = await disk.stat(native(file));
    await fs.write(file, Buffer.from('longer than before'));
    await fs.write(file, Buffer.from('short'));
    assert.equal(await read(other), 'short');
    assert.equal((await disk.stat(native(file))).ino, ino);
    await dispose();
  });

  test(
    'local: write refuses a read-only file, and needs no right to its directory',
    { skip: unrestricted },
    async () => {
      const [, create] = implementations[0]!;
      const { fs, root, native, write, read, dispose } = await create();
      const file = fs.join(root, 'file');
      await write(file, 'old');
      await disk.chmod(native(file), 0o444);
      await assert.rejects(fs.write(file, Buffer.from('new')), { name: 'FileError', code: 'permission' });
      assert.equal(await read(file), 'old');
      await disk.chmod(native(file), 0o644);
      await disk.chmod(native(root), 0o555);
      await fs.write(file, Buffer.from('new'));
      assert.equal(await read(file), 'new');
      await disk.chmod(native(root), 0o755);
      await dispose();
    },
  );

  test('local: read refuses a pipe instead of waiting at it', { skip: process.platform === 'win32' }, async () => {
    const [, create] = implementations[0]!;
    const { fs, root, native, dispose } = await create();
    execFileSync('mkfifo', [native(fs.join(root, 'pipe'))]);
    await assert.rejects(fs.read(fs.join(root, 'pipe'), 0, 1), { name: 'FileError', code: 'invalid' });
    await dispose();
  });

  for (const [implementation, create] of implementations) {
    test(`${implementation}: realPath follows links on the way and at the end`, { skip: noLinks }, async () => {
      const { fs, root, native, write, dispose } = await create();
      const at = (...names: string[]) => names.reduce((path, name) => fs.join(path, name), root);
      await fs.createDirectory(at('dir'));
      await write(at('dir', 'file'), 'x');
      await fs.createLink(at('link'), native(at('dir')), 'directory');
      await fs.createLink(at('broken'), native(at('missing')));
      const real = await fs.realPath(at('dir', 'file'));
      assert.equal(await fs.realPath(at('link', 'file')), real);
      assert.equal(await fs.realPath(at('link')), await fs.realPath(at('dir')));
      for (const path of [at('broken'), at('missing')]) {
        await assert.rejects(fs.realPath(path), { name: 'FileError', code: 'not-found' });
      }
      await dispose();
    });
  }

  test('sends each URI to the driver of its scheme', async () => {
    const fs = two();
    await fs.createDirectory('one:///only-here');
    assert.equal((await fs.list('one:///')).length, 1);
    assert.equal((await fs.list('two:///')).length, 0);
    assert.deepEqual(await fs.roots(), ['one:///', 'two:///']);
  });

  test('refuses what no driver can do', async () => {
    const fs = two();
    await rejects(fs.list('sftp://host/'), 'unsupported');
    await rejects(fs.list('/not/a/uri'), 'invalid');
    await rejects(fs.rename('one:///a', 'two:///a'), 'cross-device');
    await rejects(fs.copyFile('one:///a', 'two:///a'), 'unsupported');
    assert.throws(() => fs.register(createMemoryFileSystem('one')), /already registered/);
    for (const scheme of ['x', 'UPPER', 'no scheme']) {
      assert.throws(() => fs.register(createMemoryFileSystem(scheme)), /not a filesystem scheme/, scheme);
    }
    for (const uri of ['one:///a%zz', 'one:///a%2Fb', 'one:///%ff']) {
      await rejects(fs.stat(uri), 'invalid');
    }
  });
});

describe('local-fs plugin', () => {
  test('registers the local filesystem', async () => {
    let start = '';
    const probe: Plugin = {
      id: 'probe',
      activate: (app) => {
        start = app.filesystems.display(app.filesystems.startDirectory);
      },
    };
    const host = createKernel([filesystems, localFs, probe], assert.fail);
    await host.start();
    assert.equal(start, process.cwd());
    await host.shutdown();
  });
});

/** Each test gets a fresh directory; `at` joins names onto it. */
function sandboxed(create: () => Promise<Sandbox>) {
  return (body: (sandbox: Sandbox, at: (...names: string[]) => string) => Promise<void>) => async () => {
    const sandbox = await create();
    const at = (...names: string[]) => names.reduce((path, name) => sandbox.fs.join(path, name), sandbox.root);
    try {
      await body(sandbox, at);
    } finally {
      await sandbox.dispose();
    }
  };
}

/** Two filesystems of the same kind under different schemes. */
function two(): FileSystems {
  const fs = registered(createMemoryFileSystem('one'));
  fs.register(createMemoryFileSystem('two'));
  return fs;
}

function registered(driver: FileSystemDriver): FileSystems {
  const fs = createFileSystems();
  fs.register(driver);
  return fs;
}

function rejects(operation: Promise<unknown>, code: FileErrorCode) {
  return assert.rejects(operation, { name: 'FileError', code });
}
