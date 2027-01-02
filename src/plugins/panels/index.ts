import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/filesystems/contract';
import type {} from 'dnjs-app/plugins/input/contract';
import type { PanelFooter, PanelHandle } from 'dnjs-app/plugins/panels/contract';
import type {} from 'dnjs-app/plugins/state/contract';
import type {} from 'dnjs-app/plugins/ui/contract';
import { registerCommands } from './commands/index.ts';
import { registerKeys } from './contributions/keys.ts';
import { createPanelPair } from './pair.ts';
import type { Panel } from './panel.ts';
import { createPanelsView } from './views/panels.view.ts';

/** Set by the activation, for the way out. */
let save: (() => void) | undefined;

export const panels: Plugin = {
  id: 'panels',
  activate(app) {
    const { filesystems, input, state, ui } = app;
    let saved: string | undefined;
    const stored = state.get('panels.right');
    if (typeof stored === 'string') {
      try {
        // Written as the filesystem writes it; throws for what is not a location.
        saved = filesystems.resolve(stored, '.');
      } catch (error) {
        app.log.warn('cannot restore the panels', error instanceof Error ? error : undefined);
      }
    }
    const pair = createPanelPair(filesystems, saved, () => ui.invalidate(), {
      refreshing: () => app.events.emit('panels.refreshing'),
      shown: (panel, location) => app.events.emit('panels.shown', { panel: handleOf(panel), location }),
    });
    const handle = (panel: Panel): PanelHandle => ({
      get location() {
        return panel.location;
      },
      go: (location) => panel.go(location),
      activate: () => pair.activate(panel),
    });
    const sides = [handle(pair.left), handle(pair.right)] as const;
    const handleOf = (panel: Panel) => sides[panel === pair.left ? 0 : 1];
    /** One entry for each footer added, with its widget for either side. */
    const footers = new Set<readonly [PanelFooter, PanelFooter]>();
    save = () => state.set('panels.right', pair.right.location);

    app.provide('panels', {
      sides,
      addFooter(create) {
        const widgets = [create(sides[0]), create(sides[1])] as const;
        footers.add(widgets);
        ui.invalidate();
        return () => {
          footers.delete(widgets);
          ui.invalidate();
        };
      },
      get activeLocation() {
        return pair.active.location;
      },
      get otherLocation() {
        return pair.other.location;
      },
      get current() {
        const { items, cursor, location } = pair.active;
        const item = items[cursor];
        return item && !item.up ? filesystems.join(location, item.name) : undefined;
      },
      get selection() {
        const { items, cursor, marked, location } = pair.active;
        const chosen = marked.size
          ? items.filter((item) => marked.has(item.name))
          : items.filter((item, at) => at === cursor && !item.up);
        return chosen.map((item) => filesystems.join(location, item.name));
      },
      async refresh() {
        await pair.refresh();
        // Nothing to stay in where an operation removed the directory.
        await Promise.all([pair.left, pair.right].filter((panel) => panel.gone).map((panel) => panel.leave()));
      },
      async go(location) {
        const { active } = pair;
        await active.go(location);
        return active.location === location ? undefined : active.error;
      },
      unmark(locations) {
        const { active } = pair;
        active.unmark(
          new Set(
            locations
              .filter((location) => filesystems.parent(location) === active.location)
              .map((location) => filesystems.name(location)),
          ),
        );
      },
      focus(location) {
        const { active } = pair;
        if (filesystems.parent(location) !== active.location) {
          return;
        }
        const name = filesystems.name(location);
        const at = active.items.findIndex((item) => !item.up && item.name === name);
        if (at !== -1) {
          active.move(at - active.cursor);
        }
      },
    });

    ui.add(
      createPanelsView({
        panels: [pair.left, pair.right],
        theme: ui.theme,
        format: ui.format,
        measure: (text) => ui.measure(text),
        title: (panel) => filesystems.display(panel.location),
        active: () => pair.active,
        activate: pair.activate,
        open: () => void app.commands.execute('panel.open'),
        footers: (panel) => Array.from(footers, (widgets) => widgets[panel === pair.left ? 0 : 1]),
        failed: (error) => app.events.emit('app.error', new Error('a panel footer failed', { cause: error })),
      }),
    );
    input.focus(['panel', 'global']);

    registerKeys(input);
    registerCommands(app.commands, pair);

    app.events.on('app.started', async () => {
      await pair.refresh();
      // The saved directory may have been removed since.
      if (pair.right.gone) {
        await pair.right.leave();
      }
    });
  },
  deactivate: () => save?.(),
};
