// The command line: the directory of the active panel as the prompt, and the line that is typed.
import type { LineEditor, Theme, View } from 'dnjs-app/plugins/ui/contract';

export interface CommandLineOptions {
  readonly line: LineEditor;
  /** What stands before the line. */
  readonly prompt: () => string;
  readonly theme: Theme;
  /** Columns a text takes on screen. */
  readonly measure: (text: string) => number;
}

export function createCommandLineView({ line, prompt, theme, measure }: CommandLineOptions): View {
  /** A prompt leaves at least half of the row to type in: the start of a long path goes. */
  const fitted = (columns: number) => {
    const full = prompt();
    if (measure(full) <= columns) {
      return full;
    }
    const kept = Array.from(full);
    while (kept.length && measure(kept.join('')) >= columns) {
      kept.shift();
    }
    return `~${kept.join('')}`;
  };

  return {
    area: 'bottom',
    height: 1,
    context: 'commandLine',
    draw(surface) {
      surface.fill(0, 0, surface.width, 1, theme.commandLine);
      surface.text(0, 0, fitted(Math.floor(surface.width / 2)), theme.commandLine);
    },
    layout({ width }) {
      const start = measure(fitted(Math.floor(width / 2)));
      return [
        {
          widget: line,
          x: start,
          y: 0,
          width: width - start,
          height: 1,
          focused: true,
        },
      ];
    },
  };
}
