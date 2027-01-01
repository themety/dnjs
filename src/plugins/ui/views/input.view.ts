// A line to type in under its label, as a dialog holds it.
import type { InputItem, Theme } from '../contract.ts';
import { clip, wrap } from '../wrap.ts';
import { createLabel } from './label.view.ts';
import { createTextField, INPUT_PADDING } from './text-field.view.ts';

export interface InputOptions {
  readonly label: string;
  readonly value: string;
  readonly theme: Theme;
  readonly measure: (grapheme: string) => number;
}

export function createInput({ label, value, theme, measure }: InputOptions): InputItem {
  const line = createTextField(value, theme, measure);
  /** The label is padded like the text in the line. */
  const written = (columns: number) => wrap(label, columns - INPUT_PADDING * 2, measure);
  return {
    get value() {
      return line.value;
    },
    width: () => Infinity,
    height: (columns) => written(columns).length + 1,
    // The line stays when the label has to go.
    minHeight: 1,
    layout({ width, height }) {
      const rows = height - 1;
      return [
        {
          widget: createLabel(clip(written(width), rows), theme),
          x: 0,
          y: 0,
          width,
          height: rows,
        },
        {
          widget: line,
          x: 0,
          y: rows,
          width,
          height: 1,
        },
      ];
    },
    key: ({ key, ctrl, alt }) => !ctrl && !alt && line.press(key),
    type(text) {
      line.insert(text);
      return true;
    },
  };
}
