// The state of one panel: where it is, what is there, and the cursor. Drawing is in views/panel.view.ts.
import type { Entry, FileSystems } from 'dnjs-app/plugins/filesystems/contract';
import type { Outcome } from 'dnjs-app/plugins/panels/contract';
import { extensionOf } from './highlight.ts';

export interface Item {
  readonly name: string;
  readonly directory: boolean;
  readonly executable?: boolean | undefined;
  /** The `..` row. */
  readonly up: boolean;
  readonly size?: number | undefined;
  readonly modified?: Date | undefined;
}

export type SortKey = 'name' | 'extension' | 'date' | 'size';

export interface Sort {
  readonly key: SortKey;
  /** Names and extensions start with A, dates with the newest, sizes with the largest; reversed the other way. */
  readonly reversed: boolean;
}

export interface Panel {
  readonly location: string;
  readonly items: readonly Item[];
  readonly cursor: number;
  /** Why the last directory could not be read. */
  readonly error: string | undefined;
  /** The directory shown is not there any more. */
  readonly gone: boolean;
  readonly sort: Sort;
  /** Names of the marked items; they are all in `items`. */
  readonly marked: ReadonlySet<string>;
  /** Sorting by the same key again reverses the order. */
  sortBy(key: SortKey): void;
  /** Marks or unmarks the item under the cursor; `..` cannot be marked. */
  mark(): void;
  /** Takes the marks off the items of these names. */
  unmark(names: ReadonlySet<string>): void;
  /** The first of `rows` visible items, keeping the cursor among them. */
  scroll(rows: number): number;
  move(by: number): void;
  /** Moves by as many items as are visible. */
  page(direction: -1 | 1): void;
  /** Enters the directory under the cursor. */
  open(): Promise<void>;
  /** Goes up, past directories that cannot be read. */
  leave(): Promise<void>;
  /** Shows another directory; stays where it is, with the `error`, if that cannot be read. */
  go(next: string): Promise<Outcome>;
  /** Reads the directory again, keeping the cursor on its name. */
  refresh(): Promise<void>;
}

/** Numbers in names count by value, and case does not matter. */
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** `shown` is told of every directory the panel has read. */
export function createPanel(
  filesystems: FileSystems,
  start: string,
  changed: () => void,
  shown: (location: string) => void = () => {},
): Panel {
  let location = start;
  /** The directory of the last request. */
  let wanted = start;
  let items: readonly Item[] = [];
  let cursor = 0;
  let top = 0;
  let visible = 1;
  let error: string | undefined;
  let gone = false;
  let sort: Sort = { key: 'name', reversed: false };
  let marked: ReadonlySet<string> = new Set();
  /** Only the answer to the last request counts: an earlier directory may answer later. */
  let request = 0;

  const moveTo = (index: number) => {
    cursor = Math.max(0, Math.min(index, items.length - 1));
    changed();
  };

  /** `focus` is asked when the answer is there: the cursor may have moved meanwhile. */
  const load = async (next: string, focus: () => string | undefined = () => undefined): Promise<Outcome> => {
    const mine = ++request;
    wanted = next;
    const up =
      filesystems.parent(next) === undefined
        ? []
        : [
            {
              name: '..',
              directory: true,
              up: true,
            },
          ];
    let entries: Entry[];
    try {
      entries = await filesystems.list(next);
    } catch (thrown) {
      if (mine !== request) {
        return 'superseded';
      }
      wanted = location;
      error = filesystems.describe(thrown);
      // What is shown must be there: rows of a directory that cannot be read again are not. And if nothing was
      // read yet, the way out has to be there.
      if (next === location) {
        gone = isMissing(thrown);
        items = up;
        cursor = 0;
        marked = new Set();
      }
      changed();
      return 'failed';
    }
    if (mine !== request) {
      return 'superseded';
    }
    const stays = next === location;
    const name = focus();
    const listed = entries.map(toItem);
    // A mark stays with its name in this directory, also when the file is written anew, but not when a directory
    // takes the name of a file or the other way round.
    const kept = stays ? items.filter((item) => marked.has(item.name)) : [];
    marked = new Set(
      kept
        .filter((item) => listed.some((now) => now.name === item.name && now.directory === item.directory))
        .map((item) => item.name),
    );
    location = next;
    error = undefined;
    gone = false;
    items = [...up, ...listed.toSorted(order(sort))];
    const found = items.findIndex((item) => item.name === name);
    moveTo(found !== -1 ? found : stays ? cursor : 0);
    shown(next);
    return 'shown';
  };

  const leave = async () => {
    let child = location;
    for (let parent = filesystems.parent(child); parent !== undefined; parent = filesystems.parent(child)) {
      const name = filesystems.name(child);
      if ((await load(parent, () => name)) !== 'failed') {
        return;
      }
      child = parent;
    }
  };

  return {
    get location() {
      return location;
    },
    get items() {
      return items;
    },
    get cursor() {
      return cursor;
    },
    get error() {
      return error;
    },
    get gone() {
      return gone;
    },
    get sort() {
      return sort;
    },
    get marked() {
      return marked;
    },
    sortBy(key) {
      sort = { key, reversed: sort.key === key && !sort.reversed };
      const name = items[cursor]?.name;
      items = [...items.filter((item) => item.up), ...items.filter((item) => !item.up).toSorted(order(sort))];
      moveTo(items.findIndex((item) => item.name === name));
    },
    mark() {
      const item = items[cursor];
      if (!item || item.up) {
        return;
      }
      const next = new Set(marked);
      if (!next.delete(item.name)) {
        next.add(item.name);
      }
      marked = next;
      changed();
    },
    unmark(names) {
      marked = new Set([...marked].filter((name) => !names.has(name)));
      changed();
    },
    scroll(rows) {
      visible = Math.max(1, rows);
      // No empty rows at the end while there is something above.
      top = Math.max(0, Math.min(top, items.length - visible));
      top = Math.max(cursor - visible + 1, Math.min(top, cursor));
      return top;
    },
    move: (by) => moveTo(cursor + by),
    page: (direction) => moveTo(cursor + direction * visible),
    async open() {
      const item = items[cursor];
      if (item?.up) {
        await leave();
      } else if (item?.directory) {
        await load(filesystems.join(location, item.name));
      }
    },
    leave,
    go: (next) => load(next),
    async refresh() {
      // Where the panel is going, if it is on its way: reading must not call it back.
      await load(wanted, () => items[cursor]?.name);
    },
  };
}

function toItem({ name, type, linkTo, executable, size, modified }: Entry): Item {
  return {
    name,
    directory: type === 'directory' || linkTo === 'directory',
    executable,
    up: false,
    size,
    modified,
  };
}

/** Directories first, whatever the order; items with equal keys go by name. */
function order({ key, reversed }: Sort): (a: Item, b: Item) => number {
  const direction = reversed ? -1 : 1;
  return (a, b) => {
    if (a.directory !== b.directory) {
      return a.directory ? -1 : 1;
    }
    return direction * (compareBy(key, a, b) || byName.compare(a.name, b.name) || (a.name < b.name ? -1 : 1));
  };
}

function compareBy(key: SortKey, a: Item, b: Item): number {
  if (key === 'extension') {
    return byName.compare(extensionOf(a.name), extensionOf(b.name));
  }
  if (key === 'date') {
    return (b.modified?.getTime() ?? 0) - (a.modified?.getTime() ?? 0);
  }
  // A directory has no size of its own.
  if (key === 'size' && !a.directory) {
    return (b.size ?? 0) - (a.size ?? 0);
  }
  return 0;
}

function isMissing(thrown: unknown): boolean {
  const code = thrown instanceof Error && 'code' in thrown ? thrown.code : undefined;
  return code === 'not-found' || code === 'not-directory';
}
