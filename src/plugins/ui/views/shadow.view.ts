// The shadows of Dos Navigator, added around a widget by whoever places it.
import type { Placement, Surface, Theme } from '../contract.ts';

export interface Shadow {
  /** The columns it takes to the right of the widget, and the rows below it. */
  readonly right: number;
  readonly below: number;
  /** Draws around a widget of this size at the top left of `surface`. */
  draw(surface: Surface, width: number, height: number, theme: Theme): void;
}

/** What is behind stays readable, but dark. */
export const WINDOW_SHADOW: Shadow = {
  right: 2,
  below: 1,
  draw(surface, width, height, theme) {
    surface.restyle(width, 1, 2, height, theme.shadow);
    surface.restyle(2, height, width - 2, 1, theme.shadow);
  },
};

/** Half as thick as a row: the shadow of a button. */
export const BUTTON_SHADOW: Shadow = {
  right: 1,
  below: 1,
  draw(surface, width, height, theme) {
    surface.text(width, 0, '▄', theme.buttonShadow);
    surface.fill(width, 1, 1, height - 1, theme.buttonShadow, '█');
    surface.text(1, height, '▀'.repeat(width), theme.buttonShadow);
  },
};

/** A placement of the same widget with a shadow around it, which takes no pointer. */
export function withShadow(
  { widget, x, y, width, height }: Placement,
  theme: Theme,
  shadow: Shadow = WINDOW_SHADOW,
): Placement {
  return {
    widget: {
      draw: (surface) => shadow.draw(surface, width, height, theme),
      layout: () => [
        {
          widget,
          x: 0,
          y: 0,
          width,
          height,
        },
      ],
    },
    x,
    y,
    width: width + shadow.right,
    height: height + shadow.below,
  };
}
