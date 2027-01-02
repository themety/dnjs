// What the menus hold. Plugins put entries here for their own commands; the ui plugin draws them.
import type { VoidCommand } from 'dnjs-app/app';

interface Entry {
  readonly label: string;
  /** Chooses the entry while its menu is down, in either case; its first occurrence as written is marked. */
  readonly letter: string;
  /** Entries of one menu stand by group and then by order, with a line between groups. */
  readonly group: number;
  readonly order: number;
}

/** A menu: in the bar without a `parent`, otherwise opening from that menu. */
export interface Submenu extends Entry {
  /** What its entries name as their `parent`. */
  readonly id: string;
  readonly parent?: string;
}

/** The keys of the command are written beside it and choose it while the menu is in use. */
export interface MenuAction extends Entry {
  readonly parent: string;
  readonly command: VoidCommand;
}

export type MenuEntry = Submenu | MenuAction;

export interface MenuRegistry {
  /**
   * An entry may come before its parent. Throws for the id of another menu. Returns the removal.
   */
  add(entry: MenuEntry): () => void;
  /**
   * What a menu holds, from the top, or the bar; a menu with nothing in it is left out. An entry is the same
   * object every time.
   */
  entries(parent?: string): readonly MenuEntry[];
}

declare module 'dnjs-app/app' {
  interface BuiltinServices {
    menu: MenuRegistry;
  }
  interface Events {
    /** An entry was added or removed. */
    'menu.changed': void;
  }
}
