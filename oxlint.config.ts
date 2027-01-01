// Boundaries from docs/dev/architecture.md are enforced here.
import { readdirSync } from 'node:fs';
import { defineConfig, type DummyRuleMap } from 'oxlint';

// oxlint exports the rule map but not the options of a rule: derive them.
type RestrictedImports = Extract<NonNullable<DummyRuleMap['no-restricted-imports']>, unknown[]>[number];
type Ban = Extract<NonNullable<Extract<RestrictedImports, { patterns?: unknown }>['patterns']>[number], object>;

const piTui: Ban = {
  group: ['@earendil-works/pi-tui', '@earendil-works/pi-tui/**'],
  message: 'Only plugins/pi-terminal imports pi-tui.',
};
const lezer: Ban = {
  group: ['@lezer/**'],
  message: 'Only plugins/highlighting imports Lezer; use the highlighting service.',
};
const nodeFs: Ban = {
  group: ['node:fs', 'node:fs/**', 'fs', 'fs/**'],
  message: 'Only plugins/local-fs uses node:fs; use the filesystem service.',
};

const pluginNames = readdirSync(new URL('./src/plugins', import.meta.url)).join('|');
/** Imports that leave a plugin, seen from a file `depth` folders below src/plugins. */
const leavesPlugin = (depth: number): Ban[] => [
  {
    regex: `^(\\.\\./){${depth}}(${pluginNames})(/|$)|^(\\.\\./){${depth + 1},}(kernel|plugins)(/|$)`,
    message: "Import the kernel and other plugins' contracts by package path (dnjs-app/...).",
  },
  {
    group: ['dnjs-app/plugins/**', '!dnjs-app/plugins/*/contract'],
    message: 'Only the contract of a plugin is public.',
  },
];

const restrict = (...patterns: Ban[]): DummyRuleMap => ({
  'no-restricted-imports': ['error', { patterns }],
});

const noScreen: DummyRuleMap = {
  'no-restricted-properties': [
    'error',
    {
      object: 'process',
      property: 'stdout',
      message: 'The kernel and plugins do not write to the screen.',
    },
    {
      object: 'process',
      property: 'stderr',
      message: 'The kernel and plugins do not write to the screen.',
    },
  ],
};

/** Overrides match by nesting depth, because a relative import that leaves a plugin depends on it. */
const perDepth = (folder: string, tail: string, bans: (depth: number) => Ban[]) =>
  [1, 2, 3, 4].map((depth) => ({
    files: [`src/plugins/${folder}/${'*/'.repeat(depth - 1)}${tail}`],
    rules: restrict(...bans(depth)),
  }));

export default defineConfig({
  categories: { correctness: 'error', suspicious: 'error' },
  jsPlugins: ['./lint/dnjs-rules.ts', '@stylistic/eslint-plugin'],
  rules: {
    ...restrict(piTui, lezer, nodeFs),
    'no-console': 'error',
    // `import type {}` states a dependency on a contract that only augments the kernel.
    'unicorn/require-module-specifiers': 'off',
    'dnjs/helpers-after-exports': 'error',
    // Prettier keeps an object expanded once its first property is on a new line.
    '@stylistic/object-curly-newline': ['error', { ObjectExpression: { minProperties: 3, consistent: true } }],
    'typescript/no-misused-promises': 'error',
    'typescript/no-floating-promises': [
      'error',
      {
        allowForKnownSafeCalls: [
          {
            from: 'package',
            package: 'node:test',
            name: ['describe', 'it', 'suite', 'test'],
          },
        ],
      },
    ],
  },
  // Later entries replace the options of a rule, they do not merge them.
  overrides: [
    // A spec has no public API to put first.
    { files: ['**/*.spec.ts'], rules: { 'dnjs/helpers-after-exports': 'off' } },
    { files: ['oxlint.config.ts', 'scripts/**'], rules: { 'no-restricted-imports': 'off' } },
    {
      files: ['src/kernel/**'],
      rules: {
        ...restrict(piTui, lezer, nodeFs, { regex: '(^|/)plugins(/|$)', message: 'The kernel knows no plugin.' }),
        ...noScreen,
      },
    },
    { files: ['src/plugins/**'], rules: noScreen },
    ...perDepth('*', '*.ts', (depth) => [piTui, lezer, nodeFs, ...leavesPlugin(depth)]),
    ...perDepth('local-fs', '*.ts', (depth) => [piTui, lezer, ...leavesPlugin(depth)]),
    ...perDepth('pi-terminal', '*.ts', (depth) => [lezer, nodeFs, ...leavesPlugin(depth)]),
    ...perDepth('highlighting', '*.ts', (depth) => [piTui, nodeFs, ...leavesPlugin(depth)]),
    { files: ['src/plugins/pi-terminal/**'], rules: { 'no-restricted-properties': 'off' } },
    // Tests may use node:fs. A __tests__ folder adds one level of depth.
    { files: ['src/**/__tests__/**', 'src/testing/**'], rules: restrict(piTui, lezer) },
    ...perDepth('*', '__tests__/*.ts', (depth) => [piTui, lezer, ...leavesPlugin(depth + 1)]),
    ...perDepth('pi-terminal', '__tests__/*.ts', (depth) => leavesPlugin(depth + 1)),
    ...perDepth('highlighting', '__tests__/*.ts', (depth) => [piTui, ...leavesPlugin(depth + 1)]),
  ],
});
