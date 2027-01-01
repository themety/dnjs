// The drives on the bottom frame of a panel, as DN shows them: `[ C D ]`, or `[CD]` where that is too wide, the
// drive of the panel lit. A click on a letter goes there.
import type { PanelFooter, PanelHandle } from 'dnjs-app/plugins/panels/contract';
import type { Theme } from 'dnjs-app/plugins/ui/contract';
import type { Drive, Drives } from '../drives.ts';

export function createDriveLine(panel: PanelHandle, drives: Drives, theme: Theme): PanelFooter {
  /** Where each letter was last drawn. */
  let drawn: readonly { drive: Drive; x: number }[] = [];
  const lettered = () => drives.list().filter((drive) => drive.letter !== undefined);

  return {
    width(columns) {
      const count = lettered().length;
      // A line with letters cut off would hide drives, maybe the one the panel is on.
      if (!count || columns < count + 2) {
        return 0;
      }
      return columns >= wide(count) ? wide(count) : count + 2;
    },
    draw(surface) {
      const all = lettered();
      const spaced = surface.width >= wide(all.length);
      drawn = all.map((drive, i) => ({ drive, x: spaced ? 2 + i * 2 : 1 + i }));
      surface.fill(0, 0, surface.width, 1, theme.drive);
      surface.text(0, 0, '[', theme.drive);
      surface.text(surface.width - 1, 0, ']', theme.drive);
      for (const { drive, x } of drawn) {
        surface.text(x, 0, drive.letter ?? '', drives.holds(drive, panel) ? theme.driveCurrent : theme.drive);
      }
    },
    pointer(event) {
      if (event.type !== 'click' || event.button !== 'left') {
        return false;
      }
      const hit = drawn.find(({ x }) => x === event.x);
      if (!hit) {
        return false;
      }
      panel.activate();
      void drives.go(panel, hit.drive);
      return true;
    },
  };
}

/** Columns of the line with a space between the letters. */
function wide(count: number): number {
  return count * 2 + 3;
}
