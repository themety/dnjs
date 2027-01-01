// A button of Dos Navigator: one row, its face. The shadow is added where it is placed.
import type { Theme, Widget } from '../contract.ts';
import { widthOf } from '../surface.ts';

/** `default` is what Enter presses while the focus is not on a button. */
export type ButtonState = 'normal' | 'default' | 'focused';

/** The narrowest button, so that short answers are of one size. */
const MIN_WIDTH = 8;

export interface ButtonOptions {
  readonly label: string;
  readonly state: () => ButtonState;
  readonly press: () => void;
  readonly theme: Theme;
  readonly measure: (grapheme: string) => number;
}

export interface ButtonWidget extends Widget {
  /** The columns it wants. */
  readonly width: number;
}

export function createButton({ label, state, press, theme, measure }: ButtonOptions): ButtonWidget {
  const labelWidth = widthOf(label, measure);
  return {
    // On either side of the label a space, a marker, and another space: a font without the triangles takes them
    // from one with wider cells, and at the edge the right one would reach into the shadow.
    width: Math.max(MIN_WIDTH, labelWidth + 6),
    draw(surface) {
      const { width } = surface;
      const current = state();
      const styles = {
        normal: theme.button,
        default: theme.buttonDefault,
        focused: theme.buttonFocused,
      };
      const style = styles[current];
      surface.fill(0, 0, width, 1, style);
      surface.text(Math.max(0, Math.floor((width - labelWidth) / 2)), 0, label, style);
      if (current !== 'normal') {
        surface.text(1, 0, '►', style);
        surface.text(width - 2, 0, '◄', style);
      }
    },
    pointer(event) {
      if (event.type !== 'click' || event.button !== 'left') {
        return false;
      }
      press();
      return true;
    },
  };
}
