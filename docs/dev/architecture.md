# Architecture

A single process: a small microkernel and built-in plugins, listed in `main.ts`. The plugin API is not considered stable before version 1.0.

## Kernel

The kernel provides plugin activation, services, events, commands, and logging. Plugins see it as `App`, imported from `dnjs-app/app`. It knows nothing about the terminal, input, panels, or files.

- **Services** are objects that one plugin provides and others use through a shared contract.
- **Events** are broadcast to every subscriber.
- **Commands** are actions executed by id, so that a key and a mouse click run the same code.

The kernel catches errors of plugin code and reports them as events; the UI shows them. Plugins never write to stdout or stderr and never end the process.

## Plugins

| Plugin | Responsibility |
|---|---|
| input | key bindings, focus, mouse routing |
| menu | what the drop-down menus hold |
| filesystems | one filesystem interface over registered drivers |
| local-fs | driver of the local filesystem |
| state | what is remembered between runs |
| pi-terminal | terminal backend |
| ui | widgets, layout, drawing, dialogs, function-key bar, drop-down menu |
| panels | the two file panels |
| drives | drive selection on Windows |
| file-operations | copy, move, rename, delete, create directory |
| console | command line and shell commands |
| highlighting | syntax of program text |
| viewer | file viewer |
| editor | text editor |

- A plugin puts entries for its own commands into the menus (`app.menu.add`); a menu or a submenu is an entry too. The ui plugin draws them.
- The order in `main.ts` is the dependency order. Dependency cycles are not allowed; a call in the opposite direction uses a command or an event.
- A plugin keeps apart what it does and how it is reached. A command knows nothing of keys, buttons or menus; those are added by id, in `contributions/`: `keys.ts` (`registerKeys`, to `app.input`), `key-bar.ts` (`registerKeyBar`, to `app.ui.keyBar`) and `menu.ts` (`registerMenu`, to `app.menu`). The menus ask `input` for the keys of a command; the bar takes the bindings the focus can reach and shows those whose command has a button.
- A plugin takes its services at the start of `activate`, and releases what it holds in `deactivate`, called in reverse order. `canExit` lets it ask the user before quitting.
- Plugins import each other's contracts, never implementations. A contract (`contract.ts`) holds types only and registers them by augmenting the `dnjs-app/app` module.
- `dnjs-app/app` and contracts are imported by package path (`dnjs-app/...`), and only as types.

There is no loader of external plugins yet.

## Boundaries

```mermaid
flowchart TD
    T[pi-terminal] -->|input events| I[input]
    I --> P[panels, viewer, editor, ...]
    P -->|widgets| U[ui]
    U -->|cells| T
    P -->|URI| F[filesystems]
    F --> L[local-fs]
```

- **Terminal.** Cells go out, input events come in. Only `pi-terminal` imports the TUI library, so that it can be replaced.
- **Input.** Only the input plugin listens to terminal input. It offers an event to the contexts of the focus chain; the plugin that owns a command binds its [keys](keybindings.md).
- **UI.** The screen is a tree of widgets; a plugin adds views to it. Dialogs are modal.
- **Filesystem.** Files are reached only through `app.filesystems`, and a location is a URI whose scheme names the driver. Outside tests, only `local-fs` uses `node:fs`.
- **Console.** Commands run in a real shell on the normal screen of the terminal; there is no terminal emulation.
- **Highlighting.** Only this plugin imports the parser.

## Source Layout

```text
src/
  main.ts        # list of built-in plugins
  run.ts         # kernel as a process: signals, fatal errors, exit code
  kernel/        # index.ts is what plugins see, "dnjs-app/app"
  plugins/       # one folder per plugin
  testing/       # e2e tests, in-memory terminal and filesystem
```

### Plugin Structure

A plugin has only the files it needs.

```text
plugins/<plugin>/
  contract.ts           # public: what other plugins see, types only
  index.ts              # the plugin: services, views, commands
  contributions/        # what it adds to the registries of other plugins
    keys.ts             # registerKeys: the keys of its commands
    key-bar.ts          # registerKeyBar: its buttons in the function-key bar
    menu.ts             # registerMenu: its entries in the menus
  commands/
    index.ts            # registerCommands, called from activate
    <name>.command.ts   # one command: its id and what it does
    utils/<name>.ts     # what several commands share
  views/<name>.view.ts  # one widget
  operations/<name>.ts  # one operation on user data, knows nothing about the screen
  <module>.ts           # state and logic
  utils/<name>.ts       # helpers shared by commands and views
  __tests__/<filename>.spec.ts
```

## Tests

- Unit and module tests: `__tests__/<filename>.spec.ts` next to the tested code.
- End-to-end tests: `testing/*.spec.ts`, on the in-memory terminal and filesystem.
