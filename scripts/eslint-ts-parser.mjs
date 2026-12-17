// ESLint's parser for the app's .ts files (docs/plans/ts-rename-plan.md). TypeScript 7 has no JavaScript API, so
// typescript-eslint cannot run here. Node blanks a .ts file's type syntax with spaces and keeps every line and
// column (scripts/source-code.mjs), and ESLint's own parser, espree, reads what is left: the rules see the code
// that runs, and report it at the right place. Type-only names are checked by tsc, not here.
import * as espree from 'espree';
import { codeOf } from './source-code.mjs';

export const meta = { name: 'fv-ts-strip', version: '1.0.0' };

export function parseForESLint(text, options = {}) {
  const ast = espree.parse(codeOf('file.ts', text), {
    ecmaVersion: options.ecmaVersion ?? 'latest',
    sourceType: options.sourceType ?? 'module',
    ecmaFeatures: options.ecmaFeatures,
    range: true,
    loc: true,
    tokens: true,
    comment: true,
  });
  return { ast };
}

export function parse(text, options) {
  return parseForESLint(text, options).ast;
}
