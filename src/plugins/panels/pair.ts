// The two panels and which of them has the focus.
import type { FileSystems } from 'dnjs-app/plugins/filesystems/contract';
import { createPanel, type Panel } from './panel.ts';

export interface PanelPair {
  readonly left: Panel;
  readonly right: Panel;
  readonly active: Panel;
  readonly other: Panel;
  readonly activate: (panel: Panel) => void;
  /** Reads both directories again, and whatever else may have changed with them. */
  readonly refresh: () => Promise<void>;
}

/** What the pair tells about. */
export interface PairEvents {
  readonly refreshing: () => void;
  readonly shown: (panel: Panel, location: string) => void;
}

/** The right panel opens in `saved`, when there is one. */
export function createPanelPair(
  filesystems: FileSystems,
  saved: string | undefined,
  changed: () => void,
  events: PairEvents,
): PanelPair {
  const create = (start: string) => {
    const panel: Panel = createPanel(filesystems, start, changed, (location) => events.shown(panel, location));
    return panel;
  };
  const left = create(filesystems.startDirectory);
  const right = create(saved ?? filesystems.startDirectory);
  let active = left;

  return {
    left,
    right,
    get active() {
      return active;
    },
    get other() {
      return active === left ? right : left;
    },
    activate(panel) {
      active = panel;
      changed();
    },
    async refresh() {
      events.refreshing();
      await Promise.all([left.refresh(), right.refresh()]);
    },
  };
}
