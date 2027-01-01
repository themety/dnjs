// What the application remembers from one run to the next. Settings, which the user writes, are not kept here.

/**
 * The keys, with what is written under them: JSON data. Augmented by the contract of every plugin that keeps
 * something; a key starts with the id of the plugin.
 */
export interface SavedState {}

export interface State {
  /**
   * What was saved under `key`, or `undefined`. It comes from a file that anything may have written: its owner
   * checks it before use.
   */
  get(key: keyof SavedState): unknown;
  /**
   * Keeps `value` for the next run. It is written when the plugin is deactivated, after every plugin that was
   * activated later, so a `deactivate` may still set it.
   */
  set<K extends keyof SavedState>(key: K, value: SavedState[K]): void;
}

declare module 'dnjs-app/app' {
  interface BuiltinServices {
    state: State;
  }
}
