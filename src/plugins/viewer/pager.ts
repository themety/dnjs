// The lines of a file as a viewer walks through them: only what is near is read, whatever the size.

/** Bytes read at a time. */
const CHUNK = 64 * 1024;
/** A longer line goes on in the next one, so that a file without line breaks can be walked too. */
export const MAX_LINE = 4096;
const TAB = 8;

export type Read = (offset: number, length: number) => Promise<Uint8Array>;

/** A shown line as it is in the file. */
export interface Source {
  /** The byte it begins at. */
  readonly start: number;
  /** Its text, before the tabs are expanded. */
  readonly text: string;
}

export interface Pager {
  /** The lines from `top`, at most as many as `show` asked for, tabs expanded. */
  readonly lines: readonly string[];
  /** What each of `lines` comes from. */
  readonly sources: readonly Source[];
  /** How far the last of them reaches into the file, from 0 to 1. */
  readonly seen: number;
  /** Sets how many lines there are to show, and reads them. */
  show(rows: number): Promise<void>;
  /** Moves by lines, down or with a negative number up, as far as there are any. */
  move(by: number): Promise<void>;
  toStart(): Promise<void>;
  /** Puts the last line of the file in the last row. */
  toEnd(): Promise<void>;
}

/** A line: where it is in the file, and its bytes with the line break. */
interface Line {
  readonly start: number;
  readonly end: number;
  readonly bytes: Uint8Array;
}

const decoder = new TextDecoder();

export function createPager(read: Read, size: number): Pager {
  let top = 0;
  let rows = 1;
  let lines: readonly string[] = [];
  let sources: readonly Source[] = [];
  let bottom = 0;
  let queue = Promise.resolve();

  /** At most `count` lines from `from` on. */
  const forward = async (from: number, count: number) => {
    const found: Line[] = [];
    let at = from;
    while (found.length < count && at < size) {
      const bytes = await read(at, CHUNK);
      // A file that got shorter ends where the read does.
      const next = split(bytes, at, bytes.length < CHUNK || at + bytes.length >= size, count - found.length);
      if (!next.length) {
        break;
      }
      found.push(...next);
      at = next.at(-1)?.end ?? size;
    }
    return found;
  };

  /** The starts of the lines just before `offset`, the nearest last. */
  const before = async (offset: number) => {
    const from = Math.max(0, offset - CHUNK);
    const bytes = await read(from, offset - from);
    // The first line of the window began before it, unless there is no line break to tell where.
    const first = from === 0 ? 0 : bytes.subarray(0, -1).indexOf(10) + 1;
    return split(bytes.subarray(first), from + first, true, Infinity).map(({ start }) => start);
  };

  const up = async (count: number) => {
    let left = count;
    while (left > 0 && top > 0) {
      const starts = await before(top);
      const taken = Math.min(left, starts.length);
      top = starts.at(-taken) ?? 0;
      left -= taken || left;
    }
  };

  const down = async (count: number) => {
    const found = await forward(top, rows + count);
    // The end of the file stays in the last row.
    top = found[Math.max(0, Math.min(count, found.length - rows))]?.start ?? top;
  };

  const load = async () => {
    const found = await forward(top, rows);
    sources = found.map(({ start, bytes }) => ({ start, text: decoder.decode(bytes).replace(/\r?\n$/, '') }));
    lines = sources.map(({ text }) => expand(text));
    bottom = found.at(-1)?.end ?? size;
  };

  /** One step after the other: a key may repeat faster than a disk answers. */
  const inTurn = (step: () => Promise<void> | void) => {
    const done = queue.then(step).then(load);
    queue = done.catch(() => {});
    return done;
  };

  return {
    get lines() {
      return lines;
    },
    get sources() {
      return sources;
    },
    get seen() {
      return size ? Math.min(1, bottom / size) : 1;
    },
    show: (count) =>
      inTurn(() => {
        rows = Math.max(1, count);
      }),
    move: (by) => inTurn(() => (by < 0 ? up(-by) : down(by))),
    toStart: () =>
      inTurn(() => {
        top = 0;
      }),
    toEnd: () =>
      inTurn(async () => {
        top = size;
        await up(rows);
      }),
  };
}

/** Where each code unit of `line`, and its end, is once the tabs are spaces. */
export function expandedIndexes(line: string): readonly number[] {
  const indexes: number[] = [];
  let index = 0;
  let column = 0;
  for (const character of line) {
    for (let unit = 0; unit < character.length; unit++) {
      indexes.push(index + unit);
    }
    const spaces = character === '\t' ? TAB - (column % TAB) : 0;
    index += spaces || character.length;
    column += spaces || 1;
  }
  indexes.push(index);
  return indexes;
}

/**
 * Cuts `bytes`, which begin at `base`, into at most `count` lines. A last one without a break is taken if
 * `final`, else left for the next read.
 */
function split(bytes: Uint8Array, base: number, final: boolean, count: number): Line[] {
  const found: Line[] = [];
  let start = 0;
  while (found.length < count && start < bytes.length) {
    const newline = bytes.indexOf(10, start);
    let end: number;
    if (newline !== -1 && newline - start <= MAX_LINE) {
      end = newline + 1;
    } else if (bytes.length - start > MAX_LINE) {
      end = characterStart(bytes, start + MAX_LINE);
    } else if (final) {
      end = bytes.length;
    } else {
      break;
    }
    found.push({
      start: base + start,
      end: base + end,
      bytes: bytes.subarray(start, end),
    });
    start = end;
  }
  return found;
}

/** Where the character that `at` falls into begins, so that a cut does not break it. */
function characterStart(bytes: Uint8Array, at: number): number {
  let start = at;
  // A UTF-8 character is at most four bytes, all but the first of the form `10xxxxxx`.
  while (start > at - 3 && ((bytes[start] ?? 0) & 0xc0) === 0x80) {
    start--;
  }
  return start;
}

/** Tabs to the next column that is a multiple of eight. */
function expand(line: string): string {
  const [first = '', ...rest] = line.split('\t');
  return rest.reduce((text, part) => `${text}${' '.repeat(TAB - (Array.from(text).length % TAB))}${part}`, first);
}
