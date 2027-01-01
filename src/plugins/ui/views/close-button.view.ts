// The close button in the top left corner of a window, where Dos Navigator has its `[■]`, shown while the window
// is the active one. The sign is one every monospace font has: a square from another font reaches into the bracket.
import type { Style } from 'dnjs-app/plugins/pi-terminal/contract';
import type { Widget } from '../contract.ts';

/** Columns it takes. */
export const CLOSE_WIDTH = 3;

export interface CloseButtonOptions {
  /** The colors of the brackets, which are those of the frame, and of the sign. */
  readonly frame: Style;
  readonly icon: Style;
  readonly active: () => boolean;
  readonly close: () => void;
}

export function createCloseButton({ frame, icon, active, close }: CloseButtonOptions): Widget {
  return {
    draw(surface) {
      if (active()) {
        surface.text(0, 0, '[', frame);
        surface.text(1, 0, '×', icon);
        surface.text(2, 0, ']', frame);
      }
    },
    pointer(event) {
      if (!active() || event.type !== 'click' || event.button !== 'left') {
        return false;
      }
      close();
      return true;
    },
  };
}
