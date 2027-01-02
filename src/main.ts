#!/usr/bin/env node
import { createRequire } from 'node:module';
import type { Plugin } from './kernel/index.ts';
import { commandConsole } from './plugins/console/index.ts';
import { drives } from './plugins/drives/index.ts';
import { editor } from './plugins/editor/index.ts';
import { fileOperations } from './plugins/file-operations/index.ts';
import { filesystems } from './plugins/filesystems/index.ts';
import { highlighting } from './plugins/highlighting/index.ts';
import { input } from './plugins/input/index.ts';
import { localFs } from './plugins/local-fs/index.ts';
import { menu } from './plugins/menu/index.ts';
import { panels } from './plugins/panels/index.ts';
import { piTerminal } from './plugins/pi-terminal/index.ts';
import { state } from './plugins/state/index.ts';
import { ui } from './plugins/ui/index.ts';
import { viewer } from './plugins/viewer/index.ts';
import { run } from './run.ts';

/** Written in by scripts/bundle.ts: a single file has no package.json beside it. */
declare const DNJS_VERSION: string | undefined;

/** Built-in plugins in dependency order. */
const plugins: Plugin[] = [
  input,
  menu,
  filesystems,
  localFs,
  state,
  piTerminal,
  ui,
  panels,
  // Only Windows keeps its files on drives.
  ...(process.platform === 'win32' ? [drives] : []),
  fileOperations,
  commandConsole,
  highlighting,
  viewer,
  editor,
];

if (process.argv.includes('--version')) {
  // Resolves to the root package.json from both src/ and dist/.
  const { version }: { version: string } =
    typeof DNJS_VERSION === 'string' ? { version: DNJS_VERSION } : createRequire(import.meta.url)('../package.json');
  process.stdout.write(`dnjs ${version}\n`);
} else {
  run(plugins);
}
