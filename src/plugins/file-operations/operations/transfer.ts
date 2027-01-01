// Copying and moving files and directories with everything in them, asking where a choice is needed.
import type { FileErrorCode, FileInfo, FileSystems, FileType } from 'dnjs-app/plugins/filesystems/contract';
import { type AskFailure, createAttempt } from './attempt.ts';

export type TransferKind = 'copy' | 'move';

/** What becomes of a file that is there already; `refresh` replaces what is older than the copy. */
export type ExistingFiles = 'ask' | 'overwrite' | 'skip' | 'refresh';

export type ConflictAnswer =
  | { readonly action: 'overwrite' | 'skip'; readonly all: boolean }
  | { readonly action: 'rename'; readonly name: string }
  | { readonly action: 'cancel' };

/** How much: files and links, and the bytes of the files. */
export interface Amount {
  readonly files: number;
  readonly bytes: number;
}

export interface TransferQuestions {
  /** `target` is there already. */
  conflict(target: string, incoming: Partial<FileInfo>, existing: FileInfo): Promise<ConflictAnswer>;
  /** Something could not be read, copied, moved or removed. */
  failed: AskFailure;
  /** What there is to copy is being read. */
  counting(location: string): void;
  /** Work on `location` begins. */
  progress(location: string, done: Amount, total: Amount): void;
}

export interface TransferPlan {
  readonly kind: TransferKind;
  readonly items: readonly { readonly source: string; readonly target: string }[];
  /** A directory the targets are in, which is not there yet. */
  readonly create?: string;
}

/** What is to be transferred, as it was read before anything was written. */
interface Node {
  readonly source: string;
  readonly type: FileType;
  readonly linkTo: FileInfo['linkTo'];
  readonly size: number;
  readonly modified: Date | undefined;
  readonly children: readonly Node[];
  /** Nothing under it was left out. */
  readonly whole: boolean;
}

type Found = Pick<FileInfo, 'type' | 'linkTo'> & Partial<Pick<FileInfo, 'size' | 'modified'>>;

/** `kept`: not all of it was transferred, by choice or after a failure. */
type Outcome = 'done' | 'kept' | 'cancelled';

/**
 * Where `sources` go when the user types `input`, relative to `base`: into a directory, or for one of them to a
 * new name. Several of them, or a trailing separator, mean a directory, also one that is not there yet.
 */
export async function planTransfer(
  filesystems: FileSystems,
  kind: TransferKind,
  sources: readonly string[],
  base: string,
  input: string,
): Promise<TransferPlan> {
  const destination = filesystems.resolve(base, input);
  // What follows a separator is a name inside; else it lengthens the last name.
  const slashed = filesystems.parent(filesystems.resolve(base, `${input}x`)) === destination;
  const info = await find(filesystems, destination);
  const directory = info?.type === 'directory' || info?.linkTo === 'directory';
  const [first] = sources;
  // `dir` to `Dir` where case does not count is a new name, not a move into itself.
  const respelled =
    kind === 'move' && sources.length === 1 && first !== undefined && (await respells(filesystems, first, destination));
  const into = !respelled && (directory || sources.length > 1 || slashed);
  if (into && info && !directory) {
    throw new Error('The destination is not a directory');
  }
  return {
    kind,
    items: sources.map((source) => ({
      source,
      target: into ? filesystems.join(destination, filesystems.name(source)) : destination,
    })),
    ...(into && !info ? { create: destination } : {}),
  };
}

/**
 * Copies or moves what `plan` says, a link as itself. Stops between two files once `signal` is aborted, or
 * when a question is answered with `cancel`. Returns the sources that were transferred with everything in them.
 *
 * What is moved is renamed where that works. Else, across devices and into a directory that is there, it is
 * moved file by file, and a source is removed only once its copy is complete.
 */
export async function transferTrees(
  filesystems: FileSystems,
  plan: TransferPlan,
  existing: ExistingFiles,
  questions: TransferQuestions,
  signal: AbortSignal,
): Promise<string[]> {
  const moving = plan.kind === 'move';
  const passive = moving ? 'moved' : 'copied';
  const attempt = createAttempt(questions.failed, signal);
  let mode = existing;
  let done: Amount = { files: 0, bytes: 0 };
  let total: Amount = done;

  /** Refuses a directory that would be transferred into itself, or merged with what holds it. */
  const checkApart = async (source: string, target: string) => {
    if (await isInside(filesystems, target, source)) {
      throw new Error(`A directory cannot be ${passive} into itself`);
    }
    if ((await find(filesystems, target)) && (await isInside(filesystems, source, target))) {
      throw new Error(`The destination holds the directory that is ${passive}`);
    }
  };

  const checkNotOnto = async (source: string, target: string) => {
    if (await sameEntry(filesystems, source, target)) {
      throw new Error(`A file cannot be ${passive} onto itself`);
    }
  };

  /** `false` where renaming is not enough: something is in the way, or it is on another device. */
  const tryRename = async (source: string, target: string, overwrite = false) => {
    try {
      await filesystems.rename(source, target, { overwrite });
      return true;
    } catch (error) {
      if (hasCode(error, 'cross-device') || (!overwrite && hasCode(error, 'exists'))) {
        return false;
      }
      throw error;
    }
  };

  const scan = async (source: string, found: Found): Promise<Node | 'kept' | 'cancelled'> => {
    if (signal.aborted) {
      return 'cancelled';
    }
    questions.counting(source);
    const { type, linkTo, size = 0, modified } = found;
    const children: Node[] = [];
    let whole = true;
    if (type === 'directory') {
      const listed = await attempt(source, () => filesystems.list(source));
      if (typeof listed === 'string') {
        return listed;
      }
      for (const entry of listed.value) {
        const child = await scan(filesystems.join(source, entry.name), entry);
        if (child === 'cancelled') {
          return child;
        }
        if (child === 'kept') {
          whole = false;
        } else {
          children.push(child);
          whole &&= child.whole;
        }
      }
    }
    return {
      source,
      type,
      linkTo,
      size: type === 'file' ? size : 0,
      modified,
      children,
      whole,
    };
  };

  const copyLink = async ({ source, linkTo }: Node, target: string, replace: boolean) => {
    const value = await filesystems.readLink(source);
    const kind = linkTo === 'directory' ? 'directory' : 'file';
    if (!replace) {
      await filesystems.createLink(target, value, kind);
      return;
    }
    // Removing first would lose what is there if the link cannot be made: it is made beside it and takes its place.
    const parent = filesystems.parent(target) ?? target;
    const temporary = filesystems.join(parent, `.dnjs-link-${crypto.randomUUID()}`);
    await filesystems.createLink(temporary, value, kind);
    try {
      await filesystems.rename(temporary, target, { overwrite: true });
    } catch (error) {
      await filesystems.remove(temporary);
      throw error;
    }
  };

  /**
   * One file or link; `renamed` asks to try again at another target, and `copied` that the source of a move is
   * still to be removed.
   */
  const transferOne = async (node: Node, target: string): Promise<Outcome | 'copied' | { renamed: string }> => {
    const there = await find(filesystems, target);
    if (there) {
      await checkNotOnto(node.source, target);
      if (there.type === 'directory') {
        throw new Error('A directory is in the way');
      }
      if (mode === 'ask') {
        const answer = await questions.conflict(target, node, there);
        if (answer.action === 'cancel') {
          return 'cancelled';
        }
        if (answer.action === 'rename') {
          return { renamed: filesystems.join(filesystems.parent(target) ?? target, answer.name) };
        }
        if (answer.all) {
          mode = answer.action;
        }
        if (answer.action === 'skip') {
          return 'kept';
        }
      } else if (mode === 'skip' || (mode === 'refresh' && !(node.modified && node.modified > there.modified))) {
        return 'kept';
      }
    }
    // The look at the target, or the question about it, may have taken long.
    if (signal.aborted) {
      return 'cancelled';
    }
    if (moving && (await tryRename(node.source, target, Boolean(there)))) {
      return 'done';
    }
    if (node.type === 'symlink') {
      await copyLink(node, target, Boolean(there));
    } else {
      await filesystems.copyFile(node.source, target, { overwrite: Boolean(there) });
    }
    return moving ? 'copied' : 'done';
  };

  const transferNode = async (node: Node, target: string): Promise<Outcome> => {
    if (signal.aborted) {
      return 'cancelled';
    }
    questions.progress(node.source, done, total);
    if (node.type === 'directory') {
      return transferDirectory(node, target);
    }
    let at = target;
    for (;;) {
      const result = await attempt(node.source, () => transferOne(node, at));
      const outcome = typeof result === 'string' ? result : result.value;
      if (typeof outcome === 'object') {
        at = outcome.renamed;
        continue;
      }
      done = add(done, { files: 1, bytes: node.size });
      return outcome === 'copied' ? removeSource(node.source) : outcome;
    }
  };

  /** After its copy, or after all that was in it. */
  const removeSource = async (source: string): Promise<Outcome> => {
    const removed = await attempt(source, () => filesystems.remove(source));
    return typeof removed === 'string' ? removed : 'done';
  };

  const transferDirectory = async (node: Node, target: string): Promise<Outcome> => {
    const made = await attempt(node.source, async () => {
      const there = await find(filesystems, target);
      // Inside a merged directory, what is not there yet moves as a whole.
      if (!there && moving && node.whole && (await tryRename(node.source, target))) {
        return true;
      }
      if (!there) {
        await filesystems.createDirectory(target);
      } else if (there.type !== 'directory') {
        // Merging through a link would write somewhere else than the user named.
        throw new Error(`A ${there.type === 'symlink' ? 'link' : 'file'} is in the way`);
      }
      return false;
    });
    if (typeof made === 'string') {
      return made;
    }
    if (made.value) {
      done = add(done, amountOf(node));
      return 'done';
    }
    let outcome: Outcome = node.whole ? 'done' : 'kept';
    for (const child of node.children) {
      const result = await transferNode(child, filesystems.join(target, filesystems.name(child.source)));
      if (result === 'cancelled') {
        return result;
      }
      if (result === 'kept') {
        outcome = result;
      }
    }
    return moving && outcome === 'done' ? removeSource(node.source) : outcome;
  };

  let prepared: boolean | undefined;
  /** Makes the destination directory, once; `false` if it cannot be made. */
  const prepare = async () => {
    const { create } = plan;
    prepared ??=
      create === undefined || typeof (await attempt(create, () => createDirectories(filesystems, create))) !== 'string';
    return prepared;
  };

  const found: { source: string; target: string; info: FileInfo }[] = [];
  for (const { source, target } of plan.items) {
    const info = await attempt(source, async () => {
      const stats = await filesystems.stat(source);
      if (stats.type === 'directory' && !(moving && (await respells(filesystems, source, target)))) {
        await checkApart(source, target);
      }
      return stats;
    });
    if (info === 'cancelled') {
      return [];
    }
    if (info !== 'kept') {
      found.push({
        source,
        target,
        info: info.value,
      });
    }
  }

  const transferred: string[] = [];
  // Everything is read before anything is copied: what the copy writes is not copied again.
  const trees: { node: Node; target: string }[] = [];
  for (const { source, target, info } of found) {
    if (moving) {
      // What can be renamed needs no reading.
      if (!(await prepare())) {
        return transferred;
      }
      const renamed = await attempt(source, async () => {
        await checkNotOnto(source, target);
        return tryRename(source, target);
      });
      if (renamed === 'cancelled') {
        return transferred;
      }
      if (renamed === 'kept') {
        continue;
      }
      if (renamed.value) {
        transferred.push(source);
        continue;
      }
    }
    const node = await scan(source, info);
    if (node === 'cancelled') {
      return transferred;
    }
    if (node !== 'kept') {
      trees.push({ node, target });
    }
  }
  if (trees.length && !(await prepare())) {
    return transferred;
  }
  total = trees.map(({ node }) => amountOf(node)).reduce(add, total);
  for (const { node, target } of trees) {
    const outcome = await transferNode(node, target);
    if (outcome === 'cancelled') {
      break;
    }
    if (outcome === 'done') {
      transferred.push(node.source);
    }
  }
  return transferred;
}

function add(a: Amount, b: Amount): Amount {
  return { files: a.files + b.files, bytes: a.bytes + b.bytes };
}

function amountOf({ type, size, children }: Node): Amount {
  return children.map(amountOf).reduce(add, { files: type === 'directory' ? 0 : 1, bytes: size });
}

/** What is at `location`, a link as itself. */
async function find(filesystems: FileSystems, location: string): Promise<FileInfo | undefined> {
  try {
    return await filesystems.stat(location);
  } catch (error) {
    if (hasCode(error, 'not-found')) {
      return undefined;
    }
    throw error;
  }
}

function hasCode(error: unknown, code: FileErrorCode): boolean {
  return error instanceof Error && 'code' in error && error.code === code;
}

/** Creates the directory and those above it that are missing. */
async function createDirectories(filesystems: FileSystems, location: string): Promise<void> {
  const missing: string[] = [];
  for (let at: string | undefined = location; at !== undefined; at = filesystems.parent(at)) {
    if (await find(filesystems, at)) {
      break;
    }
    missing.push(at);
  }
  for (const directory of missing.toReversed()) {
    await filesystems.createDirectory(directory);
  }
}

/** Whether `location`, which need not exist, is `directory` or lies in it, whatever links lead there. */
async function isInside(filesystems: FileSystems, location: string, directory: string): Promise<boolean> {
  const root = await filesystems.realPath(directory);
  let existing: string | undefined = location;
  while (existing !== undefined && !(await find(filesystems, existing))) {
    existing = filesystems.parent(existing);
  }
  let up = existing === undefined ? undefined : await filesystems.realPath(existing);
  while (up !== undefined && up !== root) {
    up = filesystems.parent(up);
  }
  return up === root;
}

/** Whether both are one entry of one directory, however the way to it is written. */
async function sameEntry(filesystems: FileSystems, a: string, b: string): Promise<boolean> {
  if (filesystems.name(a) !== filesystems.name(b)) {
    return false;
  }
  const [first, second] = await Promise.all(
    [a, b].map((location) => filesystems.realPath(filesystems.parent(location) ?? location)),
  );
  return first === second;
}

/** Whether `to` is only another spelling of the entry `from`, as on a case-insensitive filesystem. */
async function respells(filesystems: FileSystems, from: string, to: string): Promise<boolean> {
  const name = filesystems.name(to);
  const parent = filesystems.parent(to);
  if (
    parent === undefined ||
    parent !== filesystems.parent(from) ||
    name === filesystems.name(from) ||
    name.toLowerCase() !== filesystems.name(from).toLowerCase() ||
    !(await find(filesystems, to))
  ) {
    return false;
  }
  return !(await filesystems.list(parent)).some((entry) => entry.name === name);
}
