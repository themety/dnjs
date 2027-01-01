// A window that is no dialog: a frame with its title, close button and a note at the bottom around its content.
import type { Theme, Widget, WindowOptions } from '../contract.ts';
import { graphemes, widthOf } from '../surface.ts';
import { CLOSE_WIDTH, createCloseButton } from './close-button.view.ts';

/** Where the close button begins, as in the dialogs. */
const CLOSE_AT = 2;
/** The first column the title may take: past the close button and a piece of the frame. */
const TITLE_FROM = CLOSE_AT + CLOSE_WIDTH + 1;

type Measure = (grapheme: string) => number;

export function createWindow({ title, state, content, close }: WindowOptions, theme: Theme, measure: Measure): Widget {
  const button = createCloseButton({
    frame: theme.frameActive,
    icon: theme.marked,
    active: () => true,
    close,
  });
  return {
    draw(surface) {
      const { width, height } = surface;
      surface.fill(0, 0, width, height, theme.text);
      surface.frame(0, 0, width, height, theme.frameActive);
      const heading = ` ${fitted(title(), width - TITLE_FROM * 2 - 2, measure)} `;
      const at = Math.max(TITLE_FROM, Math.floor((width - widthOf(heading, measure)) / 2));
      surface.text(at, 0, heading, theme.titleActive);
      const note = ` ${state()} `;
      surface.text(width - widthOf(note, measure) - 2, height - 1, note, theme.frameActive);
    },
    layout: ({ width, height }) => [
      {
        widget: button,
        x: CLOSE_AT,
        y: 0,
        width: CLOSE_WIDTH,
        height: 1,
      },
      {
        widget: content,
        x: 1,
        y: 1,
        width: width - 2,
        height: height - 2,
        focused: true,
      },
    ],
    // Nothing under the window gets the pointer.
    pointer: () => true,
  };
}

/** The end of a path says which file it is. */
function fitted(text: string, columns: number, measure: Measure): string {
  if (widthOf(text, measure) <= columns) {
    return text;
  }
  const kept = graphemes(text);
  while (kept.length && widthOf(kept.join(''), measure) >= columns) {
    kept.shift();
  }
  return `~${kept.join('')}`;
}
