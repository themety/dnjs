// Who gets a key, a character or a click. Plugins register here; only this plugin listens to the terminal.
import type { VoidCommand } from 'dnjs-app/app';
import type { InputEvent, Position } from 'dnjs-app/plugins/pi-terminal/contract';

/** `resize` is not input: it goes to whoever draws. */
export type InputType = Exclude<InputEvent['type'], 'resize'>;
export type InputOf<T extends InputType> = Extract<InputEvent, { type: T }>;

export interface Binding {
  readonly context: string;
  /** A key that types nothing, with its modifiers in this order: `f5`, `ctrl+pageUp`, `ctrl+alt+shift+x`. */
  readonly key: string;
  readonly command: VoidCommand;
}

/** The context under the pointer, if there is one. */
export type PointerResolver = (position: Position, type: 'click' | 'wheel') => string | undefined;

/**
 * An event is offered to the contexts of the focus chain, innermost first, until one takes it. In each
 * context the handlers are asked in the order of registration, then the bindings.
 */
export interface InputService {
  /** `handler` answers at once whether it took the event. Returns the removal. */
  on<T extends InputType>(context: string, type: T, handler: (event: InputOf<T>) => boolean): () => void;
  /** Throws for a key already bound in the context, or one that cannot arrive. Returns the removal. */
  bind(binding: Binding): () => void;
  /** The keys bound to the command in any context, whatever has the focus, in the order of binding. */
  keys(command: VoidCommand): readonly string[];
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
