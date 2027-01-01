// The text of a dialog: written once, changing while it is shown, or an empty row between other items.
import type { DialogItem, StatusItem, Theme } from '../contract.ts';
import { widthOf } from '../surface.ts';
import { clip, cutStart, wrap } from '../wrap.ts';

type Measure = (grapheme: string) => number;

export function createText(text: string, theme: Theme, measure: Measure): DialogItem {
  return {
    width: () => Math.max(...text.split('\n').map((line) => widthOf(line, measure))),
    height: (columns) => wrap(text, columns, measure).length,
    minHeight: 0,
    draw(surface) {
      for (const [row, line] of clip(wrap(text, surface.width, measure), surface.height).entries()) {
        surface.text(0, row, line, theme.dialog);
      }
    },
  };
}

export function createStatus(text: string, theme: Theme, measure: Measure): StatusItem {
  const status: StatusItem = {
    text,
    // What comes next may be long, and the box must not change its size with it.
    width: () => Infinity,
    height: () => status.text.split('\n').length,
    minHeight: 0,
    draw(surface) {
      for (const [row, line] of clip(status.text.split('\n'), surface.height).entries()) {
        surface.text(0, row, cutStart(line, surface.width, measure), theme.dialog);
      }
    },
  };
  return status;
}

export function createGap(): DialogItem {
  return {
    width: () => 0,
    height: () => 1,
    minHeight: 0,
    spacer: true,
  };
}
