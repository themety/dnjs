// The groups of files that Dos Navigator colors apart: FILESCOL.PAS `GetFileType`, with its masks from
// STARTUP.PAS and, after them in each group, the types that came later.
import type { Item } from './panel.ts';

export type FileGroup = 'directory' | 'executable' | 'archive' | 'source' | 'document' | 'data' | 'temporary' | 'image';

/** The extensions of each group; `''` is a name without one. */
const EXTENSIONS: readonly (readonly [FileGroup, string])[] = [
  ['executable', 'exe bat com cmd btm'],
  [
    'archive',
    'arc bsa bs2 zip arj lzh hyp chz ha sqz zoo hap ice pak lim rar uc2 ain lha tar tdr gz tgz bz2 xz zst 7z',
  ],
  ['source', 'pas asm inc c cpp h hpp js jsx ts tsx py rs go java sh'],
  ['document', 'doc txt ctl diz ini md json yaml yml toml'],
  ['data', 'dbf wkz wks 123 wk1 csv db sqlite xls xlsx'],
  ['temporary', 'tmp $$$ bak swp'],
  ['image', 'pcx bmp pic gif rle ico jpg jpeg png svg webp'],
];

const GROUPS = new Map<string, FileGroup>([
  ['', 'document'],
  ...EXTENSIONS.flatMap(([group, extensions]) => extensions.split(' ').map((extension) => [extension, group] as const)),
]);

/** A numbered volume of a split archive, such as `r00`. */
const VOLUME = /^[ar]\d\d$/;

/** `undefined` for a file of no group. */
export function groupOf({ name, directory, executable }: Item): FileGroup | undefined {
  if (directory) {
    return 'directory';
  }
  if (executable) {
    return 'executable';
  }
  const type = extensionOf(name).toLowerCase();
  return GROUPS.get(type) ?? (VOLUME.test(type) ? 'archive' : undefined);
}

/** A leading dot starts a hidden name, not an extension. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1) : '';
}
