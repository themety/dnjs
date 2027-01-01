// Project rules for oxlint (docs/dev/instructions/code-style.md).
import { definePlugin, defineRule, type ESTree } from '@oxlint/plugins';

type Statement = ESTree.Program['body'][number];
type Declaration = ESTree.Function | ESTree.Class | ESTree.VariableDeclaration;
type Export = ESTree.ExportNamedDeclaration | ESTree.ExportDefaultDeclaration;

/** Private functions of a module go after its exported functions and classes. */
const helpersAfterExports = defineRule({
  create(context) {
    return {
      Program(program) {
        const exported = new Set(program.body.flatMap(namesExportedApart));
        const lastPublic = program.body.findLastIndex((statement) => isPublic(statement, exported));
        program.body
          .slice(0, Math.max(lastPublic, 0))
          .flatMap((statement) => privateHelpers(statement, exported))
          .forEach((helper) =>
            context.report({
              node: helper,
              message: `Private helper "${nameOf(helper)}" goes after the exported functions.`,
            }),
          );
      },
    };
  },
});

export default definePlugin({
  meta: { name: 'dnjs' },
  rules: { 'helpers-after-exports': helpersAfterExports },
});

/** Names exported apart from their declaration: `export { a }`, `export default a`. */
function namesExportedApart(statement: Statement): string[] {
  if (statement.type === 'ExportDefaultDeclaration') {
    return statement.declaration.type === 'Identifier' ? [statement.declaration.name] : [];
  }
  if (statement.type !== 'ExportNamedDeclaration') return [];
  return statement.specifiers.flatMap(({ local }) => (local.type === 'Identifier' ? [local.name] : []));
}

function isExport(statement: Statement): statement is Export {
  return statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration';
}

/** The function or class a statement declares, exported or not. */
function declarationOf(statement: Statement): Declaration | undefined {
  const node = isExport(statement) ? statement.declaration : statement;
  return node && isFunctionOrClass(node) ? node : undefined;
}

function isPublic(statement: Statement, exported: ReadonlySet<string>): boolean {
  const node = declarationOf(statement);
  return node !== undefined && (isExport(statement) || exported.has(nameOf(node)));
}

function privateHelpers(statement: Statement, exported: ReadonlySet<string>): Declaration[] {
  const node = declarationOf(statement);
  return node && node.type !== 'ClassDeclaration' && !isPublic(statement, exported) ? [node] : [];
}

function isFunctionOrClass(node: ESTree.Node): node is Declaration {
  if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') return true;
  return (
    node.type === 'VariableDeclaration' &&
    node.declarations.some(
      ({ init }) => init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression',
    )
  );
}

function nameOf(node: Declaration): string {
  const id = node.type === 'VariableDeclaration' ? node.declarations[0]?.id : node.id;
  return id?.type === 'Identifier' ? id.name : '';
}
