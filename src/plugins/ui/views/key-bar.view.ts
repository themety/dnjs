// The function-key bar: one row with the keys that have something to say, function keys and combinations.
import type { VoidCommand } from 'dnjs-app/app';
import type { Binding, InputService } from 'dnjs-app/plugins/input/contract';
import type { Surface, Theme, View } from '../contract.ts';
import type { KeyBarButtons } from '../key-bar-buttons.ts';
import { widthOf } from '../surface.ts';

/** Columns left free before the first key. */
const INDENT = 1;
/** Keys whose name is not their id with a capital letter. */
const NAMES: Partial<Record<string, string>> = {
  pageUp: 'PgUp',
  pageDown: 'PgDn',
  insert: 'Ins',
  delete: 'Del',
  escape: 'Esc',
};

interface Labelled {
  readonly binding: Binding;
  readonly label: string;
}

/** The columns of a drawn key, `end` excluded. */
interface KeySlot {
  readonly start: number;
  readonly end: number;
  readonly binding: Binding;
}

export function createKeyBar(
  input: InputService,
  buttons: KeyBarButtons,
  execute: (command: VoidCommand) => void,
  theme: Theme,
  measure: (grapheme: string) => number,
): View {
  let slots: readonly KeySlot[] = [];
  return {
    area: 'bottom',
    context: 'global',
    draw(surface) {
      slots = drawKeys(surface, shown(input.bindings(), buttons), theme, measure);
    },
    pointer(event) {
      if (event.type !== 'click' || event.button !== 'left') {
        return false;
      }
      const binding = slots.find(({ start, end }) => event.x >= start && event.x < end)?.binding;
      // The bar on screen may be older than the focus.
      if (!binding || !input.bindings().includes(binding)) {
        return false;
      }
      execute(binding.command);
      return true;
    },
  };
}

/** `ctrl+pageUp` as `Ctrl+PgUp`. */
export function keyName(key: string): string {
  // The last `+` may be the key itself.
  return key
    .split(/\+(?=.)/)
    .map((part) => NAMES[part] ?? part.charAt(0).toUpperCase() + part.slice(1))
    .join('+');
}

function drawKeys(
  surface: Surface,
  bindings: readonly Labelled[],
  theme: Theme,
  measure: (grapheme: string) => number,
): KeySlot[] {
  const keys = bindings.map(({ binding, label }) => ({
    name: keyName(binding.key),
    label,
    binding,
    width: widthOf(label, measure),
  }));
  const { gap, widths } = fit(keys, surface.width - INDENT);
  surface.fill(0, 0, surface.width, 1, theme.bar);
  let start = INDENT;
  return keys.map(({ name, label, binding }, i) => {
    const width = widths[i] ?? 0;
    const end = start + name.length + (width && width + 1);
    surface.text(start, 0, name, theme.barKey);
    surface.region(start + name.length + 1, 0, width, 1).text(0, 0, label, theme.bar);
    const slot = {
      start,
      end,
      binding,
    };
    start = end + gap;
    return slot;
  });
}

/**
 * The bindings of the commands with a button: function keys first, by number, then the others as they come.
 * What has two keys is shown once, with the first of them.
 */
function shown(bindings: readonly Binding[], buttons: KeyBarButtons): Labelled[] {
  return bindings
    .flatMap((binding) => {
      const label = buttons.label(binding.command);
      return label === undefined ? [] : [{ binding, label }];
    })
    .toSorted((a, b) => place(a.binding) - place(b.binding))
    .filter(({ binding }, at, all) => all.findIndex((other) => other.binding.command === binding.command) === at);
}

/** Where a key stands in the bar: a function key by its number, any other after all of them. */
function place({ key }: Binding): number {
  return Number(/^f(\d+)$/.exec(key)?.[1] ?? Number.MAX_SAFE_INTEGER);
}

/**
 * The keys stand side by side, each as wide as it is: two columns apart if that fits, else one, and then
 * the longest labels lose characters until all keys are on the row.
 */
function fit(keys: readonly { name: string; width: number }[], columns: number): { gap: number; widths: number[] } {
  const widths = keys.map(({ width }) => width);
  // A label takes a column more, for the space after the name of its key.
  const needed = (gap: number) =>
    keys.reduce(
      (sum, { name }, i) => {
        const width = widths[i] ?? 0;
        return sum + name.length + (width && width + 1);
      },
      gap * (keys.length - 1),
    );
  const gap = needed(2) <= columns ? 2 : 1;
  while (needed(gap) > columns) {
    const longest = Math.max(...widths);
    if (longest === 0) {
      break;
    }
    widths[widths.lastIndexOf(longest)] = longest - 1;
  }
  return { gap, widths };
}
