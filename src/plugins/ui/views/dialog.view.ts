// One dialog: a modal view with its box in the middle of the screen, and in the box its items and buttons.
import type { DialogItem, Placement, Surface, Theme, View, Widget } from '../contract.ts';
import type { Dialog } from '../dialogs.ts';
import { widthOf } from '../surface.ts';
import { type ButtonWidget, createButton } from './button.view.ts';
import { CLOSE_WIDTH, createCloseButton } from './close-button.view.ts';
import { BUTTON_SHADOW, withShadow } from './shadow.view.ts';

/** The box is at least and at most this wide, as far as the screen allows. */
const MIN_WIDTH = 36;
const MAX_WIDTH = 64;
/** The border and a space on either side of the items. */
const MARGIN = 2;
/** Columns between two buttons. */
const GAP = 2;
/** Where the close button begins, as in DN. */
const CLOSE_AT = 2;
/** The first column of the top frame a title may take: past the close button and a piece of the frame. */
const TITLE_FROM = CLOSE_AT + CLOSE_WIDTH + 1;

type Measure = (grapheme: string) => number;

export function createDialogView(dialog: Dialog, theme: Theme, measure: Measure): View {
  const buttons = dialog.buttons.map((label, number) =>
    createButton({
      label,
      // Away from the buttons, Enter presses one of them all the same.
      state: () => {
        if (dialog.focus === number) {
          return 'focused';
        }
        return typeof dialog.focus === 'object' && number === dialog.fallback ? 'default' : 'normal';
      },
      press: () => dialog.press(number),
      theme,
      measure,
    }),
  );
  const close = createCloseButton({
    frame: theme.dialogFrame,
    icon: theme.dialogIcon,
    active: () => dialog.active,
    close: () => dialog.press(undefined),
  });
  return {
    area: 'main',
    context: 'dialog',
    layout: (screen) => [withShadow(placeBox(screen, dialog, close, buttons, theme, measure), theme)],
    // A dialog is modal: nothing under it gets the pointer.
    pointer: () => true,
  };
}

/** The box, as large as what is in it needs and the screen allows. */
function placeBox(
  screen: Pick<Surface, 'width' | 'height'>,
  dialog: Dialog,
  close: Widget,
  buttons: readonly ButtonWidget[],
  theme: Theme,
  measure: Measure,
): Placement {
  const { title, content } = dialog;
  const wanted =
    Math.max(
      // The title is centered, between spaces, and clear of the close button on either side.
      widthOf(title, measure) + 2 + (TITLE_FROM - MARGIN) * 2,
      rowWidth(buttons),
      ...content.map((item) => item.width()),
    ) +
    MARGIN * 2;
  const width = Math.min(screen.width, Math.max(MIN_WIDTH, Math.min(wanted, MAX_WIDTH)));
  const inner = width - MARGIN * 2;
  const rows = inRows(buttons, inner);
  const needs = content.map((item) => {
    const full = item.height(inner);
    return {
      item,
      full,
      least: Math.min(full, item.minHeight ?? full),
    };
  });
  const least = 2 + needs.reduce((sum, need) => sum + need.least, 0);
  // Buttons lose their shadows before any of them is pushed off the screen.
  const shadowed = least + rows.length * (1 + BUTTON_SHADOW.below) <= screen.height;
  const rowHeight = shadowed ? 1 + BUTTON_SHADOW.below : 1;
  const { heights, space } = share(needs, screen.height - least - rows.length * rowHeight);

  const placed: Placement[] = [];
  let y = 1;
  for (const [i, { item }] of needs.entries()) {
    const height = heights[i] ?? 0;
    placed.push({
      widget: item,
      x: MARGIN,
      y,
      width: inner,
      height,
      // Under another dialog nothing is typed into.
      focused: dialog.active && dialog.focus === item,
    });
    y += height;
  }
  const firstRow = y + space;
  const children = [
    {
      widget: close,
      x: CLOSE_AT,
      y: 0,
      width: CLOSE_WIDTH,
      height: 1,
    },
    ...placed,
    ...rows.flatMap((row, number) => {
      // At the right, the last shadow ending where the items do.
      let x = Math.max(MARGIN, width - MARGIN - rowWidth(row));
      return row.map((button) => {
        const place = {
          widget: button,
          x,
          y: firstRow + number * rowHeight,
          width: button.width,
          height: 1,
        };
        x += button.width + BUTTON_SHADOW.right + GAP;
        return shadowed ? withShadow(place, theme, BUTTON_SHADOW) : place;
      });
    }),
  ];
  const height = firstRow + rows.length * rowHeight + 1;
  return {
    widget: createBox(dialog, children, theme, measure),
    x: Math.floor((screen.width - width) / 2),
    y: Math.max(0, Math.floor((screen.height - height) / 2)),
    width,
    height,
  };
}

/**
 * Hands out the rows that are left above what every item needs: to the items from the top, then to the empty
 * row above the buttons, and last to the empty rows between items. `space` is the former.
 */
function share(
  needs: readonly { item: DialogItem; full: number; least: number }[],
  spare: number,
): { heights: number[]; space: number } {
  let left = Math.max(0, spare);
  const take = (rows: number) => {
    const taken = Math.min(rows, left);
    left -= taken;
    return taken;
  };
  const heights = needs.map(({ item, full, least }) => (item.spacer ? 0 : least + take(full - least)));
  const space = take(1);
  return {
    heights: needs.map(({ item, full }, i) => (item.spacer ? take(full) : (heights[i] ?? 0))),
    space,
  };
}

/** The window of a dialog: its frame and title. */
function createBox(dialog: Dialog, children: readonly Placement[], theme: Theme, measure: Measure): Widget {
  return {
    draw(surface) {
      const { width, height } = surface;
      surface.fill(0, 0, width, height, theme.dialog);
      surface.frame(0, 0, width, height, theme.dialogFrame);
      const heading = ` ${dialog.title} `;
      const at = Math.max(TITLE_FROM, Math.floor((width - widthOf(heading, measure)) / 2));
      surface.region(at, 0, width - at - 1, 1).text(0, 0, heading, theme.dialogFrame);
    },
    layout: () => children,
    // What was clicked gets the focus, if it takes one: also an item that does nothing with the click itself.
    childPointed: (child) => dialog.focusOn(child),
    pointer(event) {
      if (event.type === 'click' && event.button === 'left') {
        const hit = children.find(
          ({ x, y, width, height }) => event.x >= x && event.x < x + width && event.y >= y && event.y < y + height,
        );
        dialog.focusOn(hit?.widget);
      }
      return false;
    },
  };
}

/** The columns of buttons side by side, with room for their shadows. */
function rowWidth(buttons: readonly ButtonWidget[]): number {
  return buttons.reduce((sum, { width }) => sum + width + BUTTON_SHADOW.right + GAP, -GAP);
}

/** As many buttons in each row as fit, at least one. */
function inRows(buttons: readonly ButtonWidget[], columns: number): ButtonWidget[][] {
  const rows: ButtonWidget[][] = [];
  for (const button of buttons) {
    const row = rows.at(-1);
    if (row && rowWidth([...row, button]) <= columns) {
      row.push(button);
    } else {
      rows.push([button]);
    }
  }
  return rows;
}
