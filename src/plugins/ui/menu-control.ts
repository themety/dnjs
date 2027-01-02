// The menu while it is in use: what is open and highlighted, and what the keys and the pointer do, as in
// `TMenuView` of Dos Navigator.
import type { VoidCommand } from 'dnjs-app/app';
import type { InputOf, InputService } from 'dnjs-app/plugins/input/contract';
import type { MenuAction, MenuEntry, MenuRegistry, Submenu } from 'dnjs-app/plugins/menu/contract';
import type { Theme, View } from './contract.ts';
import { createMenuView } from './views/menu.view.ts';

export interface Menu {
  /** What a menu holds, or the bar. */
  entries(parent?: string): readonly MenuEntry[];
  /** The menus that are down, that of the bar first; none while only the bar is shown. */
  readonly path: readonly Submenu[];
  /** The highlighted entry of a menu, or of the bar: the one chosen there last, or the first. */
  highlighted(parent?: string): MenuEntry | undefined;
  /** Shows the bar and gives it the keys, without dropping anything down. */
  activate(): void;
  close(): void;
  /**
   * Opens a menu, or closes all of them and does what the entry says. `depth` is how many menus are over the
   * one the entry is in: none for the bar.
   */
  choose(entry: MenuEntry, depth: number): void;
  /** Alt and the letter of a menu in the bar drops it down; `false` for any other key. */
  open(event: InputOf<'key'>): boolean;
  key(event: InputOf<'key'>): void;
  type(text: string): void;
}

export interface MenuOptions {
  readonly registry: MenuRegistry;
  readonly input: InputService;
  readonly execute: (command: VoidCommand) => void;
  /** Puts a view on the screen and returns its removal. */
  readonly show: (view: View) => () => void;
  readonly changed: () => void;
  readonly theme: Theme;
}

export function createMenu({ registry, input, execute, show, changed, theme }: MenuOptions): Menu {
  let shown: { readonly release: () => void; readonly remove: () => void } | undefined;
  let path: readonly Submenu[] = [];
  /** By the menu, `undefined` for the bar; kept between openings. */
  const chosen = new Map<string | undefined, MenuEntry>();

  const highlighted = (parent?: string) => {
    const entries = registry.entries(parent);
    const last = chosen.get(parent);
    return entries.find((entry) => entry === last) ?? entries[0];
  };
  const highlight = (entry: MenuEntry | undefined, parent?: string) => {
    if (entry) {
      chosen.set(parent, entry);
      changed();
    }
  };
  /** Highlights the entry `by` places on in a menu or in the bar, round the ends. */
  const step = (by: 1 | -1, parent?: string) => {
    const entries = registry.entries(parent);
    const current = highlighted(parent);
    const at = current ? entries.indexOf(current) : 0;
    highlight(entries[(at + by + entries.length) % entries.length], parent);
  };

  const activate = () => {
    shown ??= { release: input.focus(['menu']), remove: show(createMenuView(menu, input, theme)) };
  };
  const close = () => {
    shown?.remove();
    shown?.release();
    shown = undefined;
    path = [];
  };
  const choose = (entry: MenuEntry, depth: number) => {
    chosen.set(entry.parent, entry);
    if ('command' in entry) {
      close();
      execute(entry.command);
    } else {
      activate();
      path = [...path.slice(0, depth), entry];
      changed();
    }
  };
  /** Moves along the bar; a menu that was down gives way to the next one. */
  const turn = (by: 1 | -1) => {
    step(by);
    const next = highlighted();
    if (path.length && next) {
      choose(next, 0);
    }
  };
  const open = (event: InputOf<'key'>) => {
    const { key, ctrl, alt, shift } = event;
    const entry = alt && !ctrl && !shift ? byLetter(registry.entries(), key) : undefined;
    if (!entry) {
      return false;
    }
    if (entry !== path[0]) {
      choose(entry, 0);
    }
    return true;
  };

  const menu: Menu = {
    entries: (parent) => registry.entries(parent),
    get path() {
      return path;
    },
    highlighted,
    activate,
    close,
    choose,
    open,
    key(event) {
      const { key, ctrl, alt, shift } = event;
      const combination = `${ctrl ? 'ctrl+' : ''}${alt ? 'alt+' : ''}${shift ? 'shift+' : ''}${key}`;
      const down = path.at(-1);
      // The keys of the menu itself come first, as in Dos Navigator; any other may be that of an action.
      if (combination === 'f10') {
        close();
      } else if (combination === 'escape') {
        // One level back from a submenu; from a menu of the bar all the way out.
        if (path.length > 1) {
          path = path.slice(0, -1);
          changed();
        } else {
          close();
        }
      } else if (combination === 'left' || combination === 'right') {
        turn(combination === 'left' ? -1 : 1);
      } else if (combination === 'enter' || (combination === 'down' && !down)) {
        const entry = highlighted(down?.id);
        if (entry) {
          choose(entry, path.length);
        }
      } else if (down && (combination === 'up' || combination === 'down')) {
        step(combination === 'up' ? -1 : 1, down.id);
      } else if (down && (combination === 'home' || combination === 'end')) {
        highlight(registry.entries(down.id).at(combination === 'home' ? 0 : -1), down.id);
      } else if (!open(event)) {
        const hot = findByKey(registry, input, combination);
        if (hot) {
          close();
          execute(hot.command);
        }
      }
    },
    type(text) {
      const entry = byLetter(registry.entries(path.at(-1)?.id), text);
      if (entry) {
        choose(entry, path.length);
      }
    },
  };
  return menu;
}

function byLetter(entries: readonly MenuEntry[], letter: string): MenuEntry | undefined {
  return entries.find((entry) => entry.letter.toUpperCase() === letter.toUpperCase());
}

/** The action whose command has this key, in any menu. */
function findByKey(registry: MenuRegistry, input: InputService, key: string, parent?: string): MenuAction | undefined {
  for (const entry of registry.entries(parent)) {
    const found =
      'id' in entry
        ? findByKey(registry, input, key, entry.id)
        : input.keys(entry.command).includes(key)
          ? entry
          : undefined;
    if (found) {
      return found;
    }
  }
  return undefined;
}
