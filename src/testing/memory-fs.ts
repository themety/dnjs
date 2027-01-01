// A filesystem in memory with POSIX paths. It behaves as the local one does; filesystem.spec.ts holds both to that.
import { posix } from 'node:path';
import type { Entry, FileInfo, FileSystemDriver } from 'dnjs-app/plugins/filesystems/contract';
import { fileError } from '../plugins/local-fs/error.ts';

type Item = { modified: Date } & (
  { type: 'file'; content: string; executable?: boolean } | { type: 'directory' } | { type: 'symlink'; target: string }
);

export interface MemoryFileSystem extends FileSystemDriver {
  /** Creates or replaces a file; its directory must exist. */
  writeFile(path: string, content: string, modified?: Date): void;
  readFile(path: string): string;
  /** As `chmod +x` on a disk. */
  makeExecutable(path: string): void;
}

export function createMemoryFileSystem(scheme = 'memory'): MemoryFileSystem {
  /** Keyed by the path without links; the root is always there. */
  const items = new Map<string, Item>([['/', { type: 'directory', modified: new Date() }]]);

  /** Follows the links on the way to `path`, and the last one if `follow`. The result may not exist. */
  const real = (path: string, follow: boolean, hops = 0): string => {
    const names = posix.resolve('/', path).split('/').filter(Boolean);
    let at = '/';
    for (const [i, name] of names.entries()) {
      const parent = items.get(at);
      if (parent?.type !== 'directory') {
        throw fileError(parent ? 'not-directory' : 'not-found', path);
      }
      const next = posix.join(at, name);
      const item = items.get(next);
      if (item?.type === 'symlink' && (follow || i < names.length - 1)) {
        if (hops > 40) {
          throw fileError('invalid', path);
        }
        const target = posix.resolve(at, item.target);
        return real(posix.join(target, ...names.slice(i + 1)), follow, hops + 1);
      }
      at = next;
    }
    return at;
  };

  const locate = (path: string, follow = false) => {
    const key = real(path, follow);
    const item = items.get(key);
    if (!item) {
      throw fileError('not-found', path);
    }
    return { key, item };
  };

  const childrenOf = (directory: string) =>
    [...items.keys()].filter((key) => key !== '/' && posix.dirname(key) === directory);

  const create = (path: string, item: Item) => {
    const key = real(path, false);
    if (items.has(key)) {
      throw fileError('exists', path);
    }
    locate(posix.dirname(key));
    items.set(key, item);
  };

  const info = (path: string): FileInfo => {
    const { item } = locate(path);
    const target = item.type === 'symlink' ? targetItem(path) : item;
    return {
      type: item.type,
      size: item.type === 'file' ? Buffer.byteLength(item.content) : 0,
      modified: new Date(item.modified),
      linkTo: item.type === 'symlink' && target?.type !== 'symlink' ? target?.type : undefined,
      executable: target?.type === 'file' && target.executable === true,
    };
  };

  const targetItem = (path: string): Item | undefined => {
    try {
      return locate(path, true).item;
    } catch {
      return undefined;
    }
  };

  const writeFile: MemoryFileSystem['writeFile'] = (path, content, modified = new Date()) => {
    const key = real(path, true);
    locate(posix.dirname(key));
    const previous = items.get(key);
    if (previous?.type === 'directory') {
      throw fileError('is-directory', path);
    }
    items.set(key, {
      type: 'file',
      content,
      modified,
      // Replacing what a file holds leaves its permissions.
      executable: previous?.type === 'file' && previous.executable === true,
    });
  };

  // Every operation is async, so that a thrown error rejects.
  return {
    scheme,
    startDirectory: '/',
    stateDirectory: '/state/dnjs',
    toUri: (path) => `${scheme}://${path.split('/').map(encodeURIComponent).join('/')}`,
    toPath(uri) {
      const prefix = `${scheme}://`;
      try {
        if (uri.toLowerCase().startsWith(`${prefix}/`) && !/%(00|2f)/i.test(uri)) {
          return posix.resolve(uri.slice(prefix.length).split('/').map(decodeURIComponent).join('/') || '/');
        }
      } catch (error) {
        throw fileError('invalid', uri, { cause: error });
      }
      throw fileError('invalid', uri);
    },
    resolve: (base, input) => posix.resolve('/', base, input),
    join: (directory, name) => posix.join(directory, name),
    parent: (path) => (path === '/' ? undefined : posix.dirname(path)),
    name: (path) => posix.basename(path),
    roots: async () => ['/'],

    async list(path) {
      const { key, item } = locate(path, true);
      if (item.type !== 'directory') {
        throw fileError('not-directory', path);
      }
      return childrenOf(key).map((child): Entry => ({ name: posix.basename(child), ...info(child) }));
    },
    stat: async (path) => info(path),
    realPath: async (path) => locate(path, true).key,
    async read(path, offset, length) {
      const { item } = locate(path, true);
      if (item.type !== 'file') {
        throw fileError('is-directory', path);
      }
      return Buffer.from(item.content).subarray(offset, offset + length);
    },
    async write(path, content) {
      // A link that leads nowhere is there, and not to be replaced.
      if (!items.has(real(path, true)) && items.has(real(path, false))) {
        throw fileError('exists', path);
      }
      writeFile(path, Buffer.from(content).toString());
    },
    async readLink(path) {
      const { item } = locate(path);
      if (item.type !== 'symlink') {
        throw fileError('invalid', path);
      }
      return item.target;
    },

    createDirectory: async (path) => create(path, { type: 'directory', modified: new Date() }),
    createLink: async (path, target) =>
      create(path, {
        type: 'symlink',
        target,
        modified: new Date(),
      }),
    async rename(from, to, options) {
      const source = locate(from);
      const key = real(to, false);
      const target = items.get(key);
      if (key === source.key) {
        return;
      }
      const under = source.key === '/' ? '/' : `${source.key}/`;
      if (source.item.type === 'directory' && key.startsWith(under)) {
        throw fileError('invalid', to);
      }
      if (target && (!options?.overwrite || source.item.type === 'directory' || target.type === 'directory')) {
        throw fileError('exists', to);
      }
      if (target && source.item.type === 'symlink' && real(from, true) === key) {
        throw fileError('same-file', to);
      }
      if (items.get(posix.dirname(key))?.type !== 'directory') {
        throw fileError('not-found', to);
      }
      const moved = [...items].filter(([path]) => path === source.key || path.startsWith(under));
      for (const [path, item] of moved) {
        items.delete(path);
        items.set(key + path.slice(source.key.length), item);
      }
    },
    async remove(path) {
      const { key, item } = locate(path);
      if (key === '/') {
        throw fileError('busy', path);
      }
      if (item.type === 'directory' && childrenOf(key).length > 0) {
        throw fileError('not-empty', path);
      }
      items.delete(key);
    },
    async copyFile(from, to, options) {
      const source = locate(from, true);
      if (source.item.type !== 'file') {
        throw fileError('is-directory', from);
      }
      const key = real(to, false);
      const target = items.get(key);
      if (target && !options?.overwrite) {
        throw fileError('exists', to);
      }
      if (key === source.key || key === real(from, false)) {
        throw fileError('same-file', to);
      }
      if (target?.type === 'directory') {
        throw fileError('is-directory', to);
      }
      if (items.get(posix.dirname(key))?.type !== 'directory') {
        throw fileError('not-found', to);
      }
      items.set(key, { ...source.item });
    },

    writeFile,
    readFile(path) {
      const { item } = locate(path, true);
      if (item.type !== 'file') {
        throw fileError('is-directory', path);
      }
      return item.content;
    },
    makeExecutable(path) {
      const { item } = locate(path, true);
      if (item.type === 'file') {
        item.executable = true;
      }
    },
  };
}
