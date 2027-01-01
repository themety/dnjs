// The commands run since the start.

export interface History {
  add(command: string): void;
  /**
   * The command one earlier or later than the one shown, `current` being what the line holds; `undefined`
   * past an end. After the latest comes what was on the line before the walk began.
   */
  walk(by: -1 | 1, current: string): string | undefined;
  /** The line was edited: the next walk begins from the latest command again. */
  reset(): void;
}

export function createHistory(): History {
  const entries: string[] = [];
  let at = 0;
  let draft = '';

  return {
    add(command) {
      if (entries.at(-1) !== command) {
        entries.push(command);
      }
      at = entries.length;
    },
    walk(by, current) {
      const next = at + by;
      if (next < 0 || next > entries.length) {
        return undefined;
      }
      if (at === entries.length) {
        draft = current;
      }
      at = next;
      return at === entries.length ? draft : entries[at];
    },
    reset() {
      at = entries.length;
    },
  };
}
