# DNJS

[![check](https://github.com/themety/dnjs/actions/workflows/check.yml/badge.svg?branch=master)](https://github.com/themety/dnjs/actions/workflows/check.yml)
[![npm version](https://img.shields.io/npm/v/dnjs-app)](https://www.npmjs.com/package/dnjs-app)

A dual-panel terminal file manager for Node.js, inspired by Dos Navigator.

> **Early version.** DNJS copies, moves, and deletes files. Keep backups of anything important.

## Features

- Two file panels with selection and sorting
- Copy, move, rename, delete, create directory
- File viewer for files of any size
- Text editor for UTF-8 files up to 4 MB
- Syntax highlighting in the viewer and the editor
- Command line and shell console under the panels
- Keyboard and mouse

## Requirements

Linux, Windows, or macOS with Node.js 22.19 or newer.

## Installation

To install or upgrade:

```sh
npm install -g dnjs-app
```

Then run `dnjs` in a terminal.

## Keys

| Key | Action |
|---|---|
| Tab | Other panel |
| Insert, Ctrl+T | Select |
| F3 | View |
| F4 | Edit (F2 saves) |
| F5 | Copy |
| F6 | Rename or move |
| F7 | Create directory |
| F8 | Delete |
| Ctrl+O | Show or hide the console |
| F10 | Menu (Alt+F drops File down) |
| Alt+X | Quit |

Typing `exit` on the command line quits too.

If the terminal takes a function key for itself, press Esc and then the digit. All keys: [key bindings](docs/dev/keybindings.md).

## Development

```sh
npm ci
npm start        # run from source
npm run check    # types, lint, formatting, tests
```

See [architecture](docs/dev/architecture.md) and [code style](docs/dev/instructions/code-style.md).

## License

[MIT](LICENSE)
