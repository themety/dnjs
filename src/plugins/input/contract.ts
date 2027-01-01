// Who gets a key, a character or a click. Plugins register here; only this plugin listens to the terminal.
import type { Commands } from 'dnjs-app/app';
import type { InputEvent, Position } from 'dnjs-app/plugins/pi-terminal/contract';

/** `resize` is not input: it goes to whoever draws. */
export type InputType = Exclude<InputEvent['type'], 'resize'>;
export type InputOf<T extends InputType> = Extract<InputEvent, { type: T }>;

/** A command without an argument, so that a key can run it. */
export type VoidCommand = {
  [K in keyof Commands]: [Commands[K]] extends [void] ? K : never;
}[keyof Commands];

export interface Binding {
  readonly context: string;
  /** A key that types nothing, with its modifiers in this order: `f5`, `ctrl+pageUp`, `ctrl+alt+shift+x`. */
  readonly key: string;
  readonly command: VoidCommand;
  /** Shown in the function-key bar. */
  readonly label?: string;
}

/** A command with the keys that run it: what a `commands/<name>.command.ts` file exports. */
export interface CommandDefinition<T> {
  readonly id: VoidCommand;
  /** Where the keys are bound. */
  readonly contexts: readonly string[];
  /** As in a binding. */
  readonly keys: readonly string[];
  /** Shown in the function-key bar. */
  readonly label?: string;
  /** Does what the command does; `target` is what it works with. */
  readonly run: (target: T) => void | Promise<void>;
}

/** The context under the pointer, if there is one. */
export type PointerResolver = (position: Position) => string | undefined;

/**
 * An event is offered to the contexts of the focus chain, innermost first, until one takes it. In each
 * context the handlers are asked in the order of registration, then the bindings.
 */
export interface InputService {
  /** `handler` answers at once whether it took the event. Returns the removal. */
  on<T extends InputType>(context: string, type: T, handler: (event: InputOf<T>) => boolean): () => void;
  /** Throws for a key already bound in the context, or one that cannot arrive. Returns the removal. */
  bind(binding: Binding): () => void;
  /**
   * Registers the command, to run on `target`, and binds every key of it in every context. Returns the removal
   * of both.
   */
  command<T>(definition: CommandDefinition<T>, target: T): () => void;
  /**
   * The bindings of the focus chain, without those shadowed by an inner binding. A handler may still take
   * the key first.
   */
  bindings(): readonly Binding[];
  /** Puts a chain on top of the others; it is in force until released. `global` alone otherwise. */
  focus(chain: readonly string[]): () => void;
  /** Like `focus`, but stays in force over every chain put on top later: nothing else gets input. */
  override(chain: readonly string[]): () => void;
  /** A pointer event starts at the resolved context and is dropped if that is not in the focus chain. */
  setPointerResolver(resolve: PointerResolver): void;
}

declare module 'dnjs-app/app' {
  interface BuiltinServices {
    input: InputService;
  }
  interface Events {
    /** The focus chain or a binding changed. */
    'input.changed': void;
  }
}
