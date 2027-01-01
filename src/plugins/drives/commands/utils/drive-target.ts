import type { PanelHandle } from 'dnjs-app/plugins/panels/contract';

/** What the commands work with. */
export interface DriveTarget {
  readonly sides: readonly [PanelHandle, PanelHandle];
  readonly choose: (panel: PanelHandle) => Promise<void>;
}
