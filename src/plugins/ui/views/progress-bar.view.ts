// A row that fills up as work is done.
import type { ProgressBarItem, Theme } from '../contract.ts';

export function createProgressBar(theme: Theme): ProgressBarItem {
  const bar: ProgressBarItem = {
    done: undefined,
    width: () => Infinity,
    height: () => (bar.done === undefined ? 0 : 1),
    draw(surface) {
      const filled = Math.round(Math.max(0, Math.min(bar.done ?? 0, 1)) * surface.width);
      surface.fill(0, 0, filled, 1, theme.progress, '█');
      surface.fill(filled, 0, surface.width - filled, 1, theme.progress, '░');
    },
  };
  return bar;
}
