// The caption above an input line, which lights up while typing goes to the line.
import type { Theme, Widget } from '../contract.ts';
import { INPUT_PADDING } from './text-field.view.ts';

/** `lines` begin in the column where the text in the input line does. */
export function createLabel(lines: readonly string[], theme: Theme): Widget {
  return {
    draw(surface, focused) {
      const style = focused ? theme.labelFocused : theme.dialog;
      for (const [row, line] of lines.entries()) {
        surface.text(INPUT_PADDING, row, line, style);
      }
    },
  };
}
