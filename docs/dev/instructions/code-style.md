# Code Style

## Formatting

Prettier owns formatting (`.prettierrc.json`): single quotes, 120 columns. Run `npm run format`; do not format by hand.

An object literal with three or more properties has each property on its own line, even if it would fit on one. The linter checks it; `npm run lint:fix && npm run format` applies it.

## File Layout

- Private helpers (functions a module does not export, including those that serve a class) go after the exported functions and classes.
- Declare them with `function`, so that they are hoisted. A `const` declared below its first use fails at run time if it is used while the module loads.

The order is checked by the `dnjs/helpers-after-exports` lint rule (`lint/dnjs-rules.ts`). Spec files are exempt.

## Plugin Files

Where commands, views, and other parts of a plugin go: [Plugin Structure](../architecture.md#plugin-structure).

## Types

- Do not declare your own type when one already exists: import it from the package or module that owns it.
- If the package does not export it, derive it from what is exported (`Extract`, `Pick`, `Parameters`, `ReturnType`, indexed access).


## Programming Style

- Prefer a functional style when it adds no cost: derive values instead of accumulating them in mutable variables.
