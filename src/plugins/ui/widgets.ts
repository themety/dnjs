// The ready made items of a dialog, as `ui.widgets` offers them.
import type { Theme, Widgets } from './contract.ts';
import { createCheckbox } from './views/checkbox.view.ts';
import { createInput } from './views/input.view.ts';
import { createProgressBar } from './views/progress-bar.view.ts';
import { createRadioGroup } from './views/radio-group.view.ts';
import { createTextField } from './views/text-field.view.ts';
import { createGap, createStatus, createText } from './views/text.view.ts';
import { createWindow } from './views/window.view.ts';

export function createWidgets(theme: Theme, measure: (grapheme: string) => number): Widgets {
  return {
    line: () => createTextField('', theme, measure, { padding: 0, style: theme.commandLine }),
    text: (text) => createText(text, theme, measure),
    gap: createGap,
    input: ({ label, value = '' }) =>
      createInput({
        label,
        value,
        theme,
        measure,
      }),
    radio: (choices, value) => createRadioGroup(choices, value, theme, measure),
    checkbox: (label) => createCheckbox(label, theme, measure),
    status: (text) => createStatus(text, theme, measure),
    progressBar: () => createProgressBar(theme),
    window: (options) => createWindow(options, theme, measure),
  };
}
