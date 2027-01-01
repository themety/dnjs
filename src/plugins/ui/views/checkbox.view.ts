// A checkbox as Dos Navigator shows it: `[X]` or `[ ]` and its label.
import type { CheckboxItem, Theme } from '../contract.ts';
import { widthOf } from '../surface.ts';
import { INPUT_PADDING } from './text-field.view.ts';

/** `[X] ` before the label. */
const MARK = 4;

export function createCheckbox(label: string, theme: Theme, measure: (grapheme: string) => number): CheckboxItem {
  const checkbox: CheckboxItem = {
    checked: false,
    width: () => INPUT_PADDING + MARK + widthOf(label, measure),
    height: () => 1,
    draw(surface, focused) {
      const style = focused ? theme.optionFocused : theme.option;
      surface.text(INPUT_PADDING, 0, `[${checkbox.checked ? 'X' : ' '}] ${label}`, style);
    },
    pointer(event) {
      if (event.type !== 'click' || event.button !== 'left') {
        return false;
      }
      checkbox.checked = !checkbox.checked;
      return true;
    },
    type(text) {
      if (text !== ' ') {
        return false;
      }
      checkbox.checked = !checkbox.checked;
      return true;
    },
  };
  return checkbox;
}
