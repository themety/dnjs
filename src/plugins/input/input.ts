// The routing of input to contexts, without the kernel and the terminal.
import type { InputEvent } from 'dnjs-app/plugins/pi-terminal/contract';
import type { Binding, InputService, InputType, PointerResolver, VoidCommand } from './contract.ts';

export interface Input {
  readonly service: InputService;
  readonly receive: (event: Exclude<InputEvent, { type: 'resize' }>) => void;
}

type Handler = (event: InputEvent) => boolean;
type KeyInput = Extract<InputEvent, { type: 'key' }>;

/** How long after Esc a digit still means a function key. */
const PREFIX_MS = 1000;
const NAMED_KEY =
  /^(escape|tab|enter|backspace|delete|insert|clear|home|end|pageUp|pageDown|up|down|left|right|f([1-9]|1[0-2]))$/;
/** `space` or one character: alone they arrive as text, so only Ctrl or Alt makes them a key. */
const TYPED_KEY = /^(space|.)$/u;

/** `register` makes a command known to whoever `execute` asks; it returns the removal. */
export function createInput(
  execute: (command: VoidCommand) => void,
  register: (command: VoidCommand, run: () => void | Promise<void>) => () => void,
  changed: () => void = () => {},
): Input {
  const handlers = new Map<string, Set<{ run: Handler }>>();
  const bindings = new Map<string, Binding>();
  const chains: { contexts: readonly string[] }[] = [{ contexts: ['global'] }];
  const overrides: { contexts: readonly string[] }[] = [];
  let resolvePointer: PointerResolver | undefined;
  let escapedAt: number | undefined;

  const active = () => (overrides.at(-1) ?? chains.at(-1))?.contexts ?? [];

  /** Puts `chain` on a stack; the release takes out that entry, wherever it is by then. */
  const push = (stack: { contexts: readonly string[] }[], chain: readonly string[]) => {
    const entry = { contexts: [...chain] };
    stack.push(entry);
    changed();
    return () => {
      const at = stack.indexOf(entry);
      if (at !== -1) {
        stack.splice(at, 1);
        changed();
      }
    };
  };

  const offer = (event: InputEvent, contexts: readonly string[]) => {
    const chain = active();
    for (const context of contexts) {
      // A copy: a handler may add or remove handlers.
      for (const { run } of Array.from(handlers.get(`${context} ${event.type}`) ?? [])) {
        // A handler that changed the focus, to open a dialog say, ends the dispatch even if it did not take
        // the event: nothing under the dialog may still act on it.
        if (run(event) || active() !== chain) {
          return;
        }
      }
      const binding = event.type === 'key' ? bindings.get(`${context} ${combination(event)}`) : undefined;
      if (binding) {
        execute(binding.command);
        return;
      }
    }
  };

  const service: InputService = {
    on<T extends InputType>(context: string, type: T, handler: (event: Extract<InputEvent, { type: T }>) => boolean) {
      const name = `${context} ${type}`;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- it is only given events of its type
      const registration = { run: handler as Handler };
      const set = handlers.get(name) ?? new Set();
      handlers.set(name, set.add(registration));
      return () => void set.delete(registration);
    },
    bind(binding) {
      const name = `${binding.context} ${binding.key}`;
      if (!canArrive(binding.key)) {
        throw new Error(`not a key that can be bound: ${binding.key}`);
      }
      if (bindings.has(name)) {
        throw new Error(`key already bound in ${binding.context}: ${binding.key}`);
      }
      const registration = { ...binding };
      bindings.set(name, registration);
      changed();
      return () => {
        if (bindings.get(name) === registration) {
          bindings.delete(name);
          changed();
        }
      };
    },
    command({ id, contexts, keys, label, run }, target) {
      const removals = [
        register(id, () => run(target)),
        ...contexts.flatMap((context) =>
          keys.map((key) =>
            service.bind({
              context,
              key,
              command: id,
              ...(label === undefined ? {} : { label }),
            }),
          ),
        ),
      ];
      return () => {
        for (const removal of removals) {
          removal();
        }
      };
    },
    bindings() {
      const byKey = new Map<string, Binding>();
      for (const context of active()) {
        for (const binding of bindings.values()) {
          if (binding.context === context && !byKey.has(binding.key)) {
            byKey.set(binding.key, binding);
          }
        }
      }
      return [...byKey.values()];
    },
    // Dialogs need not close in the order they opened.
    focus: (chain) => push(chains, chain),
    override: (chain) => push(overrides, chain),
    setPointerResolver(resolve) {
      resolvePointer = resolve;
    },
  };

  return {
    service,
    receive(event) {
      if (event.type === 'click' || event.type === 'wheel') {
        escapedAt = undefined;
        const contexts = active();
        const under = resolvePointer?.({ x: event.x, y: event.y });
        const from = under === undefined ? -1 : contexts.indexOf(under);
        if (from !== -1) {
          offer(event, contexts.slice(from));
        }
        return;
      }
      const afterEscape = escapedAt !== undefined && Date.now() - escapedAt <= PREFIX_MS;
      // Two in a row are meant for whoever clears something, not as a prefix.
      const escape = event.type === 'key' && combination(event) === 'escape';
      escapedAt = escape && !afterEscape ? Date.now() : undefined;
      offer(functionKey(event, afterEscape) ?? event, active());
    },
  };
}

function combination({ key, ctrl, alt, shift }: KeyInput): string {
  return `${ctrl ? 'ctrl+' : ''}${alt ? 'alt+' : ''}${shift ? 'shift+' : ''}${key}`;
}

function canArrive(combined: string): boolean {
  const [, ctrl, alt, shift, key = ''] = /^(ctrl\+)?(alt\+)?(shift\+)?(.+)$/.exec(combined) ?? [];
  // Alt and a digit is reported as a function key.
  if (alt && !ctrl && !shift && /^[0-9]$/.test(key)) {
    return false;
  }
  return NAMED_KEY.test(key) || (TYPED_KEY.test(key) && Boolean(ctrl ?? alt));
}

/**
 * Terminals and desktops keep some function keys. A digit after Esc stands for them; typed quickly the two
 * arrive as Alt and the digit.
 */
function functionKey(event: InputEvent, afterEscape: boolean): KeyInput | undefined {
  let digit: string | undefined;
  if (event.type === 'text' && afterEscape && !event.pasted) {
    digit = event.text;
  } else if (event.type === 'key' && event.alt && !event.ctrl && !event.shift) {
    digit = event.key;
  }
  if (digit === undefined || !/^[0-9]$/.test(digit)) {
    return undefined;
  }
  return {
    type: 'key',
    key: `f${digit === '0' ? 10 : digit}`,
    ctrl: false,
    alt: false,
    shift: false,
  };
}
