// The languages that are known, by the extension of a file. A grammar is loaded when a file first asks for it.
import type { Parser } from '@lezer/common';

export type Load = () => Promise<Parser>;

const LANGUAGES: readonly (readonly [string, Load])[] = [
  ['js mjs cjs jsx', script('jsx')],
  ['ts mts cts', script('ts')],
  ['tsx', script('ts jsx')],
  ['json', async () => (await import('@lezer/json')).parser],
  ['py pyw', async () => (await import('@lezer/python')).parser],
  ['c h cc cpp cxx hh hpp', async () => (await import('@lezer/cpp')).parser],
  ['rs', async () => (await import('@lezer/rust')).parser],
  ['go', async () => (await import('@lezer/go')).parser],
  ['java', async () => (await import('@lezer/java')).parser],
  ['css', async () => (await import('@lezer/css')).parser],
  ['html htm', html],
  ['xml svg xsd xsl', async () => (await import('@lezer/xml')).parser],
  ['yaml yml', async () => (await import('@lezer/yaml')).parser],
  ['md markdown', async () => (await import('@lezer/markdown')).parser],
];

const BY_EXTENSION = new Map(
  LANGUAGES.flatMap(([extensions, load]) => extensions.split(' ').map((extension) => [extension, load] as const)),
);

/** `undefined` for a name that tells of no known language. */
export function languageOf(name: string): Load | undefined {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? undefined : BY_EXTENSION.get(name.slice(dot + 1).toLowerCase());
}

function script(dialect: string): Load {
  return async () => (await import('@lezer/javascript')).parser.configure({ dialect });
}

/** HTML with the scripts and styles in it. */
async function html(): Promise<Parser> {
  const [{ parser }, { parseMixed }, javascript, { parser: css }] = await Promise.all([
    import('@lezer/html'),
    import('@lezer/common'),
    script('')(),
    import('@lezer/css'),
  ]);
  return parser.configure({
    wrap: parseMixed(({ name }) => {
      if (name === 'ScriptText') {
        return { parser: javascript };
      }
      return name === 'StyleText' ? { parser: css } : null;
    }),
  });
}
