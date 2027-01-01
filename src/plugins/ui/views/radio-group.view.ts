// Radio buttons as Dos Navigator shows them: one row each, `(•)` before the selected one.
import type { Choice, RadioItem, Theme } from '../contract.ts';
import { widthOf } from '../surface.ts';
import { INPUT_PADDING } from './text-field.view.ts';

/** `(•) ` before a label. */
const MARK = 4;

export function createRadioGroup<T>(
  choices: readonly Choice<T>[],
  value: T,
  theme: Theme,
  measure: (grapheme: string) => number,
): RadioItem<T> {
  const selected = () => choices.findIndex((choice) => choice.value === group.value);
  /** `false` where there is nothing to select. */
  const select = (at: number) => {
    const choice = choices[at];
    if (choice) {
      group.value = choice.value;
    }
    return Boolean(choice);
  };
  const group: RadioItem<T> = {
    value,
    width: () => INPUT_PADDING + MARK + Math.max(...choices.map(({ label }) => widthOf(label, measure))),
    height: () => choices.length,
    draw(surface, focused) {
      for (const [row, { label }] of choices.entries()) {
        const current = row === selected();
        const style = current && focused ? theme.optionFocused : theme.option;
        surface.text(INPUT_PADDING, row, `(${current ? '•' : ' '}) ${label}`, style);
      }
    },
    pointer: (event) => event.type === 'click' && event.button === 'left' && select(event.y),
    // The arrows walk the buttons, selecting; past the ends they are the dialog's.
    key({ key, ctrl, alt }) {
      if (ctrl || alt || (key !== 'up' && key !== 'down')) {
        return false;
      }
      return select(selected() + (key === 'up' ? -1 : 1));
    },
  };
  return group;
}
