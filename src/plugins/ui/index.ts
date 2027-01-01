import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/input/contract';
import type { Size } from 'dnjs-app/plugins/pi-terminal/contract';
import { registerCommands } from './commands/index.ts';
import { createDialogs } from './dialogs.ts';
import { format } from './format.ts';
import { createScreen } from './screen.ts';
import { widthOf } from './surface.ts';
import { createWidgets } from './widgets.ts';
import type { Dialogs, Ui, View, Widget } from './contract.ts';
import { theme } from './theme.ts';
import { createKeyBar } from './views/key-bar.view.ts';
import { MIN_SIZE, TOO_SMALL } from './views/too-small.view.ts';

export const ui: Plugin = {
  id: 'ui',
  activate(app) {
    const { input, terminal } = app;
    const measure = (grapheme: string) => terminal.measure(grapheme);
    const screen = createScreen(theme, measure, (error) =>
      app.events.emit('app.error', new Error('a view failed to draw', { cause: error })),
    );
    let size: Size | undefined;
    let scheduled = false;
    let rendering = false;
    let leaveSmall: (() => void) | undefined;
    let showingErrors = false;
    /** What is drawn instead of the views, while the console shows. */
    let hidden: { readonly line: Widget; readonly release: () => void } | undefined;
    /** Settles when a program that has the terminal is done. */
    let away: Promise<unknown> | undefined;
    let switching = Promise.resolve();

    const render = () => {
      // This frame answers whatever was asked for so far.
      scheduled = false;
      if (!size || away) {
        return;
      }
      rendering = true;
      try {
        // One column short of the console, so that the line cannot wrap.
        terminal.draw(hidden ? screen.renderLine(hidden.line, size.columns - 1) : screen.render(size));
      } catch (error) {
        app.events.emit('app.error', new Error('the screen failed to draw', { cause: error }));
      } finally {
        rendering = false;
      }
    };
    // A view asking for a frame while it is drawn would ask for ever.
    const invalidate = () => {
      if (!scheduled && !rendering) {
        scheduled = true;
        queueMicrotask(() => {
          if (scheduled) {
            render();
          }
        });
      }
    };

    /** Passes the pointer on to the widgets of `view`, through the context of the view. */
    const listen = (view: View) =>
      (['click', 'wheel'] as const).map((type) => input.on(view.context, type, (event) => screen.pointer(view, event)));
    const add = (view: View, place: (view: View) => () => void) => {
      const remove = place(view);
      const removals = listen(view);
      invalidate();
      return () => {
        remove();
        for (const removal of removals) {
          removal();
        }
        invalidate();
      };
    };

    /** Keys must not act on what cannot be seen; the console has no size too small. */
    const guardSize = () => {
      if (!hidden && size && (size.columns < MIN_SIZE.columns || size.rows < MIN_SIZE.rows)) {
        leaveSmall ??= input.override([TOO_SMALL]);
      } else {
        leaveSmall?.();
        leaveSmall = undefined;
      }
    };

    /** One change between the views and the console after the other. */
    const inTurn = (change: () => Promise<void>) => {
      const done = switching.then(change);
      switching = done.catch(() => {});
      return done;
    };
    const hide: Ui['hide'] = (line, focus) =>
      inTurn(async () => {
        if (!hidden) {
          await terminal.hide();
          hidden = { line, release: input.focus(focus) };
          guardSize();
          render();
        }
      });
    const show = () =>
      inTurn(async () => {
        // The program keeps the terminal until it ends.
        await away;
        if (hidden) {
          await terminal.show();
          hidden.release();
          hidden = undefined;
          guardSize();
          render();
        }
      });
    const handOver: Ui['handOver'] = async (run) => {
      if (!hidden || away) {
        throw new Error('the terminal is handed over from the console only, to one program');
      }
      const done = (async () => {
        await terminal.suspend();
        try {
          return await run();
        } finally {
          await terminal.resume();
        }
      })();
      away = done.catch(() => {});
      try {
        return await done;
      } finally {
        away = undefined;
        render();
      }
    };

    const widgets = createWidgets(theme, measure);
    const dialogs = createDialogs(
      input,
      (view) => {
        // A question nobody can see would take the input for good.
        if (hidden || away) {
          void app.commands.execute('ui.show');
        }
        return add(view, screen.addModal);
      },
      widgets,
      theme,
      measure,
      invalidate,
    );
    app.commands.register('ui.show', show);

    app.provide('ui', {
      get hidden() {
        return Boolean(hidden);
      },
      hide,
      show,
      print: (text) => {
        if (hidden) {
          terminal.print(text);
        }
      },
      handOver,
      ...dialogs,
      theme,
      widgets,
      format,
      add: (view) => add(view, screen.add),
      invalidate,
      measure: (text) => widthOf(text, measure),
    });
    // Added before any other view, so it is the lowest one.
    add(
      createKeyBar(input, (command) => void app.commands.execute(command), theme, measure),
      screen.add,
    );

    app.events.on('terminal.resize', ({ columns, rows }) => {
      size = { columns, rows };
      guardSize();
      // Until there is a screen, errors are left to the kernel, which prints them at exit.
      if (!showingErrors) {
        showingErrors = true;
        app.events.on('app.error', errorReporter(dialogs));
      }
      render();
    });

    app.events.on('input.changed', invalidate);

    registerCommands(input, app);

    input.setPointerResolver((position) => (leaveSmall ? TOO_SMALL : (screen.viewAt(position)?.context ?? 'global')));
  },
};

/** Shows each error once: what fails with every frame would reopen its dialog for ever. */
function errorReporter(dialogs: Dialogs): (error: Error) => void {
  const shown = new Set<string>();
  return (error) => {
    const text = messages(error).join('\n');
    if (!shown.has(text)) {
      shown.add(text);
      // The failure may be in drawing a frame, during which no new one can be asked for.
      queueMicrotask(() => void dialogs.message({ title: 'Error', text }));
    }
  };
}

/** What an error and its causes say. */
function messages({ message, cause }: Error): string[] {
  return [message, ...(cause instanceof Error ? messages(cause) : [])];
}
