// What the checking scripts need to treat an app file the same whether it is .js or .ts.
//
// The app files are being renamed from .js to .ts (docs/plans/ts-rename-plan.md). Every script that lists app
// files or parses their text asks this file, so a renamed file is neither skipped nor a parse error.
//
// Node's stripTypeScriptTypes blanks the type syntax with spaces and keeps every line and column, so acorn and
// espree can read the result and the line numbers a script reports stay right. Today no app file is .ts, and
// every function here returns what the scripts did before.
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

/** The extensions an app file may have. A `.d.ts` file also matches; use isCodeFile to leave those out. */
export const APP_CODE = /\.(js|ts)$/;

/** True for a .js or .ts file; false for a declaration file (.d.ts), which holds no code. */
export function isCodeFile(rel) {
  return APP_CODE.test(rel) && !rel.endsWith('.d.ts');
}

/* stripTypeScriptTypes prints an ExperimentalWarning on first use on some Node versions; drop only that one. */
function strip(text) {
  const emit = process.emitWarning;
  process.emitWarning = (warning, ...rest) => {
    const name = typeof rest[0] === 'string' ? rest[0] : rest[0]?.type;
    const message = typeof warning === 'string' ? warning : warning?.message;
    if (name === 'ExperimentalWarning' && /stripTypeScriptTypes/.test(message || '')) return;
    return emit.call(process, warning, ...rest);
  };
  try {
    return stripTypeScriptTypes(text, { mode: 'strip' });
  } finally {
    process.emitWarning = emit;
  }
}

/** The text a parser can read: `text` as it is for .js, with the types blanked for .ts (never for .d.ts). */
export function codeOf(rel, text) {
  return /\.ts$/.test(rel) && !rel.endsWith('.d.ts') ? strip(text) : text;
}

/** Reads one file by absolute path and returns codeOf its text. */
export function readCode(absPath) {
  return codeOf(absPath, readFileSync(absPath, 'utf-8'));
}
