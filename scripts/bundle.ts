// The application as one minified file, bundle/dnjs.mjs. The native helpers of pi-tui cannot be part of it:
// they go beside it, where pi-tui looks for them.
import { chmod, cp, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const output = new URL('bundle/', root);
const file = new URL('dnjs.mjs', output);

const { version }: { version: string } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));

await rm(output, { recursive: true, force: true });
await build({
  entryPoints: [fileURLToPath(new URL('src/main.ts', root))],
  outfile: fileURLToPath(file),
  bundle: true,
  minify: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  define: { DNJS_VERSION: JSON.stringify(version) },
  logLevel: 'warning',
});
await chmod(file, 0o755);
// Linux needs its helper for the clipboard only, which the application does not read.
for (const platform of ['darwin', 'win32']) {
  const prebuilds = `native/${platform}/prebuilds/`;
  const from = new URL(`node_modules/@earendil-works/pi-tui/${prebuilds}`, root);
  await cp(from, new URL(prebuilds, output), { recursive: true });
}
