// The drives, and moving a panel to one of them.
import type { FileSystems } from 'dnjs-app/plugins/filesystems/contract';
import type { PanelHandle } from 'dnjs-app/plugins/panels/contract';
import type { Ui } from 'dnjs-app/plugins/ui/contract';
import { askDrive } from './views/drive-dialog.view.ts';

export interface Drive {
  /** The top of its tree. */
  readonly root: string;
  readonly label: string;
  /** In capitals; what stands for it on the line under a panel. */
  readonly letter: string | undefined;
}

export interface Drives {
  /** As last listed: none until the first listing is there. */
  readonly list: () => readonly Drive[];
  /** Lists the drives again, and returns them. */
  readonly update: () => Promise<readonly Drive[]>;
  /** Takes note of where a panel is, to go back there. */
  readonly remember: (panel: PanelHandle, location: string) => void;
  /** Whether the panel is on this drive. */
  readonly holds: (drive: Drive, panel: PanelHandle) => boolean;
  /** Back to where the panel was on the drive, or else to its top. */
  readonly go: (panel: PanelHandle, drive: Drive) => Promise<void>;
  /** Asks for a drive and goes there. */
  readonly choose: (panel: PanelHandle) => Promise<void>;
}

export function createDrives(filesystems: FileSystems, ui: Ui): Drives {
  let drives: readonly Drive[] = [];
  let asking = false;
  let requests = 0;
  /** Where each panel was, by the top of the tree it was in. */
  const places = new WeakMap<PanelHandle, Map<string, string>>();

  /** A drive letter may be written in either case. */
  const topOf = (location: string): string => {
    const parent = filesystems.parent(location);
    return parent === undefined ? location.toLowerCase() : topOf(parent);
  };

  const update = async () => {
    const mine = ++requests;
    const roots = await filesystems.roots();
    const listed = roots.map((root) => {
      const label = filesystems.display(root);
      return {
        root,
        label,
        letter: /\p{L}/u.exec(label)?.[0].toUpperCase(),
      };
    });
    // An older listing may answer last: the newest request is the one that counts.
    if (mine === requests) {
      drives = listed;
      ui.invalidate();
    }
    return listed;
  };

  const holds = (drive: Drive, panel: PanelHandle) => topOf(drive.root) === topOf(panel.location);

  const go = async (panel: PanelHandle, { root }: Drive) => {
    const back = places.get(panel)?.get(topOf(root));
    // The top where there is nothing to return to, or that is not there any more. A return that the user has
    // moved on from is left alone.
    if (back === undefined || (await panel.go(back)) === 'failed') {
      await panel.go(root);
    }
  };

  const ask = async (panel: PanelHandle) => {
    const listed = await update();
    const [first, ...rest] = listed.map((drive) => ({ value: drive.root, label: drive.label }));
    if (!first) {
      return;
    }
    const current = listed.find((drive) => holds(drive, panel))?.root ?? first.value;
    const root = await askDrive(ui, [first, ...rest], current);
    const chosen = listed.find((drive) => drive.root === root);
    if (chosen) {
      await go(panel, chosen);
    }
  };

  return {
    list: () => drives,
    update,
    remember(panel, location) {
      const visited = places.get(panel) ?? new Map<string, string>();
      places.set(panel, visited.set(topOf(location), location));
    },
    holds,
    go,
    async choose(panel) {
      // Listing the drives may take a while: a second press must not open a second list.
      if (asking) {
        return;
      }
      asking = true;
      try {
        await ask(panel);
      } finally {
        asking = false;
      }
    },
  };
}
