// Filesystems as the application sees them. A location is a URI (`file:///home/x`); only the filesystem it
// belongs to understands the part after the scheme.

export type FileType = 'file' | 'directory' | 'symlink' | 'other';

export interface FileInfo {
  readonly type: FileType;
  /** Means something for a file only. */
  readonly size: number;
  readonly modified: Date;
  /** What a symlink leads to; absent when it is broken. */
  readonly linkTo?: Exclude<FileType, 'symlink'> | undefined;
  /** A file, or a link to one, that its permissions let be run; never where they say no such thing, as on Windows. */
  readonly executable?: boolean | undefined;
}

/**
 * One name in a directory; size and date are absent when they cannot be read. A name may hold characters
 * that cannot be shown; it must be passed back unchanged.
 */
export type Entry = { readonly name: string } & Pick<FileInfo, 'type' | 'linkTo' | 'executable'> &
  Partial<Pick<FileInfo, 'size' | 'modified'>>;

export type FileErrorCode =
  | 'not-found'
  | 'exists'
  | 'permission'
  | 'not-directory'
  | 'is-directory'
  | 'not-empty'
  | 'cross-device'
  | 'same-file'
  | 'busy'
  | 'no-space'
  | 'invalid'
  | 'unsupported'
  | 'unknown';

/**
 * Every operation of a filesystem rejects with this; recognise it by `name`. `path` is the side of the
 * operation that failed, as far as it is known.
 */
export interface FileError extends Error {
  readonly name: 'FileError';
  readonly code: FileErrorCode;
  readonly path: string;
}

export interface WriteOptions {
  /** Replaces a file or link at the destination; a directory is never replaced. */
  readonly overwrite?: boolean;
}

/**
 * Primitives only: recursion, conflicts and progress belong to their caller. A symlink is treated as
 * itself by `stat`, `remove` and `rename`; `list` and `copyFile` follow it. A `path` is a URI in
 * `FileSystems` and a path of its own in a driver.
 */
export interface FileSystem {
  /** Where the application was started, or the top of a filesystem that has no such place. */
  readonly startDirectory: string;
  /** Where the application keeps what outlives it; neither it nor its parents need exist. */
  readonly stateDirectory: string;
  /** A path typed by the user, relative to `base` unless absolute. */
  resolve(base: string, input: string): string;
  /** `name` is one name; `FileSystems` throws `invalid` for anything else. */
  join(directory: string, name: string): string;
  /** `undefined` for a root. */
  parent(path: string): string | undefined;
  /** `''` for a root. */
  name(path: string): string;
  /** The tops of all trees: drives on Windows. */
  roots(): Promise<string[]>;

  /** In no particular order, without `.` and `..`. */
  list(path: string): Promise<Entry[]>;
  stat(path: string): Promise<FileInfo>;
  readLink(path: string): Promise<string>;
  /**
   * The same place with every link on the way to it, and `path` itself, followed: two of them that are one
   * directory come out alike. Rejects with `not-found` for what leads nowhere.
   */
  realPath(path: string): Promise<string>;
  /**
   * At most `length` bytes of a file from `offset` on: fewer only where it ends. Follows links; rejects with
   * `invalid` for what is neither a file nor a directory.
   */
  read(path: string, offset: number, length: number): Promise<Uint8Array>;
  /**
   * Replaces what a file holds, or creates it. Follows links, and rejects with `exists` for one that leads
   * nowhere. Permissions and owner stay. A failure leaves the old content, except where keeping the file
   * what it was needs writing into it: hard links, and whatever else `local-fs` cannot carry over.
   */
  write(path: string, content: Uint8Array): Promise<void>;

  createDirectory(path: string): Promise<void>;
  /**
   * `target` is what the link stores, as `readLink` returns it, not a URI. `kind` matters on Windows when
   * the target does not exist yet.
   */
  createLink(path: string, target: string, kind?: 'file' | 'directory'): Promise<void>;
  /**
   * Fails with `cross-device` when the move needs a copy, and with `same-file` when `to` is another name of
   * the same file. Renaming to itself does nothing.
   */
  rename(from: string, to: string, options?: WriteOptions): Promise<void>;
  /** A file, a link or an empty directory. */
  remove(path: string): Promise<void>;
  /**
   * Keeps the modification date. A failed copy leaves an existing destination as it was; for that,
   * overwriting needs a writable directory.
   */
  copyFile(from: string, to: string, options?: WriteOptions): Promise<void>;
}

/** One filesystem, working with paths of its own. */
export interface FileSystemDriver extends FileSystem {
  /** The scheme of its URIs, in lower case. */
  readonly scheme: string;
  toUri(path: string): string;
  /** Rejects with `invalid` what is not a URI of this filesystem. */
  toPath(uri: string): string;
}

/**
 * Every registered filesystem behind one interface. `rename` across two of them fails with
 * `cross-device`, `copyFile` with `unsupported`.
 */
export interface FileSystems extends FileSystem {
  /** A scheme has one driver. */
  register(driver: FileSystemDriver): void;
  /** A location as the user knows it, such as a path without the scheme. */
  display(uri: string): string;
  /** What went wrong, in words for the user. */
  describe(error: unknown): string;
}

declare module 'dnjs-app/app' {
  interface BuiltinServices {
    filesystems: FileSystems;
  }
}
