// The local filesystem over node:fs.
import { randomUUID } from 'node:crypto';
import type { BigIntStats, Stats } from 'node:fs';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import type { Entry, FileErrorCode, FileInfo, FileSystemDriver, FileType } from 'dnjs-app/plugins/filesystems/contract';
import { fileError, isFileError } from './error.ts';
import { decodeName, encodePath } from './names.ts';
import { stateDirectory } from './state-directory.ts';
import { toPath, toUri } from './uri.ts';

const CODES: Readonly<Record<string, FileErrorCode>> = {
  ENOENT: 'not-found',
  EEXIST: 'exists',
  EACCES: 'permission',
  EPERM: 'permission',
  EROFS: 'permission',
  ENOTDIR: 'not-directory',
  EISDIR: 'is-directory',
  ENOTEMPTY: 'not-empty',
  EXDEV: 'cross-device',
  EBUSY: 'busy',
  ETXTBSY: 'busy',
  ENOSPC: 'no-space',
  EDQUOT: 'no-space',
  EINVAL: 'invalid',
  ENAMETOOLONG: 'invalid',
  ELOOP: 'invalid',
};

export interface LocalFileSystem extends FileSystemDriver {
  /**
   * For the way out: no file is written or copied from now on, and it resolves when those in progress are
   * done. Ending the process before would leave half of one.
   */
  readonly close: () => Promise<void>;
}

export function createLocalFileSystem(): LocalFileSystem {
  const pending = new Set<Promise<void>>();
  let closed = false;
  /** Runs a change that takes several steps, so that `close` waits for it. */
  const tracked = (subject: string, change: () => Promise<void>) => {
    if (closed) {
      return Promise.reject(fileError('busy', subject));
    }
    const running = guard(subject, change);
    const done = () => void pending.delete(running);
    pending.add(running);
    void running.then(done, done);
    return running;
  };

  return {
    close: async () => {
      closed = true;
      await Promise.allSettled(pending);
    },
    scheme: 'file',
    toUri,
    toPath,
    startDirectory: process.cwd(),
    // Only when asked for: a system without a home directory must not keep the application from starting.
    get stateDirectory() {
      return stateDirectory();
    },
    resolve: (base, input) => path.resolve(base, input),
    join: (directory, name) => path.join(directory, name),
    parent(of) {
      const parent = path.dirname(of);
      return parent === of ? undefined : parent;
    },
    name: (of) => path.basename(of),
    roots: () => (process.platform === 'win32' ? drives() : Promise.resolve(['/'])),

    list: (directory) =>
      guard(directory, async () => {
        const entries = await fs.readdir(encodePath(directory), { withFileTypes: true, encoding: 'buffer' });
        return Promise.all(entries.map((entry) => describeEntry(directory, decodeName(entry.name), typeOf(entry))));
      }),
    stat: (of) => guard(of, () => info(of)),
    readLink: (of) => guard(of, async () => decodeName(await fs.readlink(encodePath(of), { encoding: 'buffer' }))),
    realPath: (of) => guard(of, async () => decodeName(await fs.realpath(encodePath(of), { encoding: 'buffer' }))),
    read: (of, offset, length) => guard(of, () => read(of, offset, length)),
    write: (of, content) => tracked(of, () => write(of, content)),

    createDirectory: (of) =>
      guard(of, async () => {
        await fs.mkdir(encodePath(of));
      }),
    createLink: (of, target, kind) =>
      guard(of, () => fs.symlink(encodePath(target), encodePath(of), kind === 'directory' ? 'dir' : kind)),
    rename: (from, to, options) => guard(from, () => rename(from, to, options?.overwrite === true)),
    remove: (of) =>
      guard(of, async () => {
        const raw = encodePath(of);
        const stats = await fs.lstat(raw);
        await (stats.isDirectory() ? fs.rmdir(raw) : fs.unlink(raw));
      }),
    copyFile: (from, to, options) => tracked(from, () => copyFile(from, to, options?.overwrite === true)),
  };
}

/** Turns what node:fs throws into a `FileError`. */
async function guard<T>(subject: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isFileError(error) || !(error instanceof Error) || !('code' in error)) {
      throw error;
    }
    throw fileError(CODES[String(error.code)] ?? 'unknown', subject, { cause: error });
  }
}

function typeOf(item: { isFile(): boolean; isDirectory(): boolean; isSymbolicLink(): boolean }): FileType {
  if (item.isSymbolicLink()) {
    return 'symlink';
  }
  if (item.isDirectory()) {
    return 'directory';
  }
  return item.isFile() ? 'file' : 'other';
}

async function info(of: string): Promise<FileInfo> {
  const stats = await fs.lstat(encodePath(of));
  const link = stats.isSymbolicLink();
  // What a link leads to tells its kind and whether it runs.
  const target = link ? await follow(of) : stats;
  const kind = link && target ? typeOf(target) : undefined;
  return {
    type: typeOf(stats),
    size: stats.size,
    modified: stats.mtime,
    linkTo: kind === 'symlink' ? undefined : kind,
    // Windows reports no permission to run.
    executable: target !== undefined && target.isFile() && (target.mode & 0o111) !== 0,
  };
}

/** A link that cannot be followed is broken as far as the user is concerned. */
async function follow(link: string): Promise<Stats | undefined> {
  try {
    return await fs.stat(encodePath(link));
  } catch {
    return undefined;
  }
}

/** One unreadable name must not fail the whole listing, so it keeps what readdir told about it. */
async function describeEntry(directory: string, name: string, type: FileType): Promise<Entry> {
  try {
    return { name, ...(await info(path.join(directory, name))) };
  } catch {
    return { name, type };
  }
}

function hasCode(error: unknown, ...codes: string[]): boolean {
  return error instanceof Error && 'code' in error && codes.includes(String(error.code));
}

/** `undefined` if nothing is there. */
async function find(of: string): Promise<BigIntStats | undefined> {
  try {
    return await fs.lstat(encodePath(of), { bigint: true });
  } catch (error) {
    if (hasCode(error, 'ENOENT')) {
      return undefined;
    }
    throw error;
  }
}

/** Some Windows filesystems report no inode; nothing is known to be the same there. */
function sameFile(a: BigIntStats, b: BigIntStats): boolean {
  return a.ino !== 0n && a.ino === b.ino && a.dev === b.dev;
}

async function linkLeadsTo(link: string, file: BigIntStats): Promise<boolean> {
  try {
    return sameFile(await fs.stat(encodePath(link), { bigint: true }), file);
  } catch (error) {
    if (hasCode(error, 'ENOENT', 'ELOOP')) {
      return false;
    }
    throw error;
  }
}

/**
 * Whether `to` is only another spelling of the entry `from`, given that both find the same file. On a
 * case-insensitive filesystem it is; two hard links are two entries, and the directory holds both.
 */
async function respells(from: string, to: string): Promise<boolean> {
  const [a, b] = [path.resolve(from), path.resolve(to)];
  if (a === b) {
    return true;
  }
  if (a.toLowerCase() !== b.toLowerCase()) {
    return false;
  }
  const names = await fs.readdir(encodePath(path.dirname(b)), { encoding: 'buffer' });
  return !names.map(decodeName).includes(path.basename(b));
}

/** node:fs replaces silently, so the destination is checked first. It can still appear in between. */
async function rename(from: string, to: string, overwrite: boolean): Promise<void> {
  const source = await fs.lstat(encodePath(from), { bigint: true });
  const target = await guard(to, () => find(to));
  const inside = path.relative(from, to);
  if (source.isDirectory() && inside && inside.split(path.sep)[0] !== '..' && !path.isAbsolute(inside)) {
    throw fileError('invalid', to);
  }
  if (target && !(sameFile(source, target) && (await respells(from, to)))) {
    if (!overwrite || source.isDirectory() || target.isDirectory()) {
      throw fileError('exists', to);
    }
    // Renaming a hard link does nothing; renaming a link over what it leads to destroys that.
    if (sameFile(source, target) || (source.isSymbolicLink() && (await linkLeadsTo(from, target)))) {
      throw fileError('same-file', to);
    }
  }
  try {
    await fs.rename(encodePath(from), encodePath(to));
  } catch (error) {
    await checkParent(to);
    throw error;
  }
}

async function read(of: string, offset: number, length: number): Promise<Uint8Array> {
  const stats = await fs.stat(encodePath(of));
  // A pipe or a device would block or never end.
  if (!stats.isFile()) {
    throw fileError(stats.isDirectory() ? 'is-directory' : 'invalid', of);
  }
  const file = await fs.open(encodePath(of));
  try {
    const bytes = Buffer.alloc(length);
    let filled = 0;
    // One call may bring less than there is.
    while (filled < length) {
      const { bytesRead } = await file.read(bytes, filled, length - filled, offset + filled);
      if (!bytesRead) {
        break;
      }
      filled += bytesRead;
    }
    return bytes.subarray(0, filled);
  } finally {
    await file.close();
  }
}

async function write(of: string, content: Uint8Array): Promise<void> {
  // A link stays a link; what it leads to gets the content.
  let target = of;
  try {
    target = decodeName(await fs.realpath(encodePath(of), { encoding: 'buffer' }));
  } catch (error) {
    if (!hasCode(error, 'ENOENT')) {
      throw error;
    }
  }
  const raw = encodePath(target);
  let stats: Stats;
  try {
    stats = await fs.stat(raw);
  } catch (error) {
    if (!hasCode(error, 'ENOENT')) {
      throw error;
    }
    // On Windows `wx` creates what a link leads to instead of failing.
    if (await find(target)) {
      throw fileError('exists', of);
    }
    await fs.writeFile(raw, content, { flag: 'wx' });
    return;
  }
  if (!stats.isFile()) {
    throw fileError(stats.isDirectory() ? 'is-directory' : 'invalid', of);
  }
  // Renaming over a file asks nothing of it: a read-only one must stay as it is.
  await fs.access(raw, fs.constants.W_OK);
  // Another file in its place would lose its other names, and on Windows its access list.
  if (stats.nlink === 1 && process.platform !== 'win32' && (await swapIn(target, content, stats))) {
    return;
  }
  const file = await fs.open(raw, 'r+');
  try {
    await file.writeFile(content);
    await file.truncate(content.length);
    await file.sync();
  } finally {
    await file.close();
  }
}

/**
 * Writes the content next to `target` and renames it over, so that a failure leaves the old one. `false`,
 * with nothing changed, where the new file cannot be made like the old one.
 */
async function swapIn(target: string, content: Uint8Array, stats: Stats): Promise<boolean> {
  const temporary = encodePath(path.join(path.dirname(target), `.dnjs-save-${randomUUID()}`));
  let file: fs.FileHandle;
  try {
    file = await fs.open(temporary, 'wx', 0o600);
  } catch (error) {
    if (hasCode(error, 'EACCES', 'EPERM')) {
      return false;
    }
    throw error;
  }
  try {
    try {
      await file.writeFile(content);
      try {
        await file.chown(stats.uid, stats.gid);
        // After the owner, whose change drops the set-id bits.
        await file.chmod(stats.mode & 0o7777);
      } catch (error) {
        if (hasCode(error, 'EPERM', 'ENOTSUP', 'ENOSYS')) {
          return false;
        }
        throw error;
      }
      // On disk before it takes the place of the old one.
      await file.sync();
    } finally {
      await file.close();
    }
    await fs.rename(temporary, encodePath(target));
    return true;
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

async function copyFile(from: string, to: string, overwrite: boolean): Promise<void> {
  const source = await fs.stat(encodePath(from), { bigint: true });
  // A pipe or a device would block or never end.
  if (!source.isFile()) {
    throw fileError(source.isDirectory() ? 'is-directory' : 'invalid', from);
  }
  const target = await guard(to, () => find(to));
  if (target) {
    if (!overwrite) {
      throw fileError('exists', to);
    }
    if (sameFile(source, target) || sameFile(await fs.lstat(encodePath(from), { bigint: true }), target)) {
      throw fileError('same-file', to);
    }
    if (target.isDirectory()) {
      throw fileError('is-directory', to);
    }
  }
  try {
    await (target ? replace(from, to, source) : copyNew(from, to, source));
  } catch (error) {
    // node:fs does not tell which side refused; an unreadable source is the one to name.
    await fs.access(encodePath(from), fs.constants.R_OK);
    await checkParent(to);
    await guard(to, () => Promise.reject(error));
  }
}

/** Systems report a destination without a directory differently, and not as the destination's fault. */
async function checkParent(to: string): Promise<void> {
  const parent = await guard(to, () => fs.stat(encodePath(path.dirname(to))));
  if (!parent.isDirectory()) {
    throw fileError('not-directory', to);
  }
}

/**
 * node:fs empties an existing destination first, deletes it on failure and writes through a link. So the
 * copy is made next to the destination and then takes its place.
 */
async function replace(from: string, to: string, source: BigIntStats): Promise<void> {
  const temporary = path.join(path.dirname(to), `.dnjs-copy-${randomUUID()}`);
  try {
    await copyNew(from, temporary, source);
    await fs.rename(encodePath(temporary), encodePath(to));
  } catch (error) {
    await fs.rm(encodePath(temporary), { force: true });
    throw error;
  }
}

async function copyNew(from: string, to: string, source: BigIntStats): Promise<void> {
  await fs.copyFile(encodePath(from), encodePath(to), fs.constants.COPYFILE_EXCL);
  // Windows keeps the date itself.
  if (process.platform === 'win32') {
    return;
  }
  try {
    await fs.utimes(encodePath(to), source.atime, source.mtime);
  } catch (error) {
    // Some mounted filesystems refuse dates; the content is copied nevertheless.
    if (!hasCode(error, 'EPERM')) {
      throw error;
    }
  }
}

/** node:fs cannot list drives, so every letter is tried. */
async function drives(): Promise<string[]> {
  const letters = Array.from({ length: 26 }, (_, i) => `${String.fromCharCode(65 + i)}:\\`);
  const found = await Promise.allSettled(letters.map((drive) => fs.stat(drive)));
  return letters.filter((_, i) => found[i]?.status === 'fulfilled');
}
