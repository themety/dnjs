// The two file panels, as other plugins see them.
import type { Widget } from 'dnjs-app/plugins/ui/contract';

/** What became of a move to another directory; `superseded` by a later one before it was read. */
export type Outcome = 'shown' | 'failed' | 'superseded';

/** One of the two panels. */
export interface PanelHandle {
  readonly location: string;
  /** Shows another directory; stays where it is, saying why, if that cannot be read. */
  go(location: string): Promise<Outcome>;
  activate(): void;
}

/** A widget a plugin puts on the bottom frame of a panel. */
export interface PanelFooter extends Widget {
  /** The columns it takes of the `available` ones; 0 to be left out. */
  width(available: number): number;
}

/** Locations are URIs of `app.filesystems`. */
export interface Panels {
  /** The left one and the right one. */
  readonly sides: readonly [PanelHandle, PanelHandle];
  /** Puts a footer on each panel, side by side with those added before; returns the removal. */
  addFooter(create: (panel: PanelHandle) => PanelFooter): () => void;
  /** The directory of the panel that has the focus. */
  readonly activeLocation: string;
  readonly otherLocation: string;
  /** The item under the cursor of the active panel, marked or not; `undefined` on `..` or in an empty list. */
  readonly current: string | undefined;
  /**
   * What an operation acts on in the active panel: the marked items, or else the one under the cursor.
   * Never `..`.
   */
  readonly selection: readonly string[];
  /** Reads both directories again. A panel whose directory is gone goes to the nearest one above it. */
  refresh(): Promise<void>;
  /** Shows `location` in the active panel; resolves with why it cannot be read, if the panel stayed. */
  go(location: string): Promise<string | undefined>;
  /** Takes the marks off these items of the active panel; what it does not list is left alone. */
  unmark(locations: readonly string[]): void;
  /** Puts the cursor of the active panel on `location`; stays where it is if the panel does not list it. */
  focus(location: string): void;
}

declare module 'dnjs-app/app' {
  interface BuiltinServices {
    panels: Panels;
  }
  interface Events {
    /** A panel has read a directory and shows it, another one or the same again. */
    'panels.shown': { readonly panel: PanelHandle; readonly location: string };
    /** Both panels are about to be read again: what may have changed with them can be, too. */
    'panels.refreshing': void;
  }
  interface Commands {
    'panel.up': void;
    'panel.down': void;
    'panel.pageUp': void;
    'panel.pageDown': void;
    'panel.first': void;
    'panel.last': void;
    'panel.open': void;
    'panel.parent': void;
    'panel.switch': void;
    'panel.refresh': void;
    'panel.mark': void;
    'panel.sortName': void;
    'panel.sortExtension': void;
    'panel.sortDate': void;
    'panel.sortSize': void;
  }
}

declare module 'dnjs-app/plugins/state/contract' {
  interface SavedState {
    /** The directory of the right panel; the left one opens where the application was started. */
    'panels.right': string;
  }
}
