// What is shown instead of everything else in a terminal too small to work in.
import type { Size } from 'dnjs-app/plugins/pi-terminal/contract';
import type { Theme, Widget } from '../contract.ts';

export const MIN_SIZE: Size = { columns: 40, rows: 10 };

/** The focus of a screen too small to show anything: only leaving works. */
export const TOO_SMALL = 'tooSmall';

export function createTooSmallView(theme: Theme): Widget {
  return {
    draw(surface) {
      surface.text(0, 0, 'Terminal too small', theme.text);
      surface.text(0, 1, `${MIN_SIZE.columns}x${MIN_SIZE.rows} is needed`, theme.text);
    },
  };
}
