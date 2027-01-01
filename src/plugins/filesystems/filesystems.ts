// Sends every operation to the driver that the scheme of the URI names.
import type { FileErrorCode, FileSystemDriver, FileSystems } from './contract.ts';
import { fileError, isFileError } from './error.ts';

const MESSAGES: Readonly<Record<FileErrorCode, string>> = {
  'not-found': 'Not found',
  exists: 'Already exists',
  permission: 'Permission denied',
  'not-directory': 'Not a directory',
  'is-directory': 'Is a directory',
  'not-empty': 'Directory is not empty',
  'cross-device': 'Is on another device',
  'same-file': 'Is the same file',
  busy: 'Is in use',
  'no-space': 'No space left',
  invalid: 'Invalid path',
  unsupported: 'Not supported',
  unknown: 'Filesystem error',
};

/** A scheme has at least two characters, so that `C:` is a drive. */
const SCHEME = /^([a-z][a-z0-9+.-]+):\/\//i;

export function createFileSystems(): FileSystems {
  const drivers = new Map<string, FileSystemDriver>();

  const locate = (uri: string) => {
    const scheme = SCHEME.exec(uri)?.[1]?.toLowerCase();
    if (!scheme) {
      throw fileError('invalid', uri);
    }
    const driver = drivers.get(scheme);
    if (!driver) {
      throw fileError('unsupported', uri);
    }
    return { driver, path: driver.toPath(uri) };
  };

  /** The driver whose directories the application itself is started in and keeps its state in. */
  const local = () => {
    const driver = drivers.get('file');
    if (!driver) {
      throw new Error('no local filesystem is registered');
    }
    return driver;
  };

  /** Runs one operation of the driver of `uri`. */
  const on = async <T>(uri: string, run: (driver: FileSystemDriver, path: string) => Promise<T>): Promise<T> => {
    const { driver, path } = locate(uri);
    return translate(driver, run(driver, path));
  };

  /** An operation between two places of one filesystem. */
  const between = async (
    from: string,
    to: string,
    otherwise: 'cross-device' | 'unsupported',
    run: (driver: FileSystemDriver, from: string, to: string) => Promise<void>,
  ) => {
    const source = locate(from);
    const target = locate(to);
    if (source.driver !== target.driver) {
      throw fileError(otherwise, to);
    }
    return translate(source.driver, run(source.driver, source.path, target.path));
  };

  return {
    register(driver) {
      const usable = SCHEME.test(`${driver.scheme}://`) && driver.scheme === driver.scheme.toLowerCase();
      if (!usable) {
        throw new Error(`not a filesystem scheme: ${driver.scheme}`);
      }
      if (drivers.has(driver.scheme)) {
        throw new Error(`filesystem scheme already registered: ${driver.scheme}`);
      }
      drivers.set(driver.scheme, driver);
    },

    get startDirectory() {
      const driver = local();
      return driver.toUri(driver.startDirectory);
    },
    get stateDirectory() {
      const driver = local();
      return driver.toUri(driver.stateDirectory);
    },
    resolve(base, input) {
      if (SCHEME.test(input)) {
        const { driver, path } = locate(input);
        return driver.toUri(path);
      }
      const { driver, path } = locate(base);
      return driver.toUri(driver.resolve(path, input));
    },
    join(directory, name) {
      const { driver, path } = locate(directory);
      const joined = driver.join(path, name);
      // `..`, `.` and separators would lead somewhere else than to this name in this directory.
      if (!name || driver.name(joined) !== name) {
        throw fileError('invalid', directory);
      }
      return driver.toUri(joined);
    },
    parent(uri) {
      const { driver, path } = locate(uri);
      const parent = driver.parent(path);
      return parent === undefined ? undefined : driver.toUri(parent);
    },
    name(uri) {
      const { driver, path } = locate(uri);
      return driver.name(path);
    },
    display: (uri) => locate(uri).path,
    describe(error) {
      if (isFileError(error)) {
        return MESSAGES[error.code];
      }
      return error instanceof Error ? error.message : String(error);
    },
    async roots() {
      const all = [...drivers.values()].map(async (driver) => (await driver.roots()).map((root) => driver.toUri(root)));
      return (await Promise.all(all)).flat();
    },

    list: (uri) => on(uri, (driver, path) => driver.list(path)),
    stat: (uri) => on(uri, (driver, path) => driver.stat(path)),
    readLink: (uri) => on(uri, (driver, path) => driver.readLink(path)),
    realPath: (uri) => on(uri, async (driver, path) => driver.toUri(await driver.realPath(path))),
    read: (uri, offset, length) => on(uri, (driver, path) => driver.read(path, offset, length)),
    write: (uri, content) => on(uri, (driver, path) => driver.write(path, content)),
    createDirectory: (uri) => on(uri, (driver, path) => driver.createDirectory(path)),
    createLink: (uri, target, kind) => on(uri, (driver, path) => driver.createLink(path, target, kind)),
    remove: (uri) => on(uri, (driver, path) => driver.remove(path)),
    rename: (from, to, options) => between(from, to, 'cross-device', (driver, a, b) => driver.rename(a, b, options)),
    copyFile: (from, to, options) => between(from, to, 'unsupported', (driver, a, b) => driver.copyFile(a, b, options)),
  };
}

/** A driver names its own paths in errors; the caller knows URIs. */
async function translate<T>(driver: FileSystemDriver, result: Promise<T>): Promise<T> {
  try {
    return await result;
  } catch (error) {
    if (!isFileError(error)) {
      throw error;
    }
    throw fileError(error.code, driver.toUri(error.path), { cause: error });
  }
}
