/* The text of an app file, for a test that reads the file or runs it itself
   (docs/plans/es-modules-plan.md, "The Bridge", rule 4). A classic script comes back as it is. A module comes back
   with its import statements and export words taken out, one blank line left for each line removed so line numbers
   hold. That is safe while every import is also a global, which the bridge keeps true. */
import { readFileSync } from 'node:fs';
import { sourceTypeOf } from '../../scripts/source-type.mjs';

const blank = text => text.replace(/[^\n]/g, '');

export function appSource(file) {
  const text = readFileSync(file, 'utf-8');
  if (sourceTypeOf(text) === 'script') return text;
  return text
    .replace(/^import\s[^;]*?\sfrom\s+['"][^'"]+['"];?[ \t]*$/gm, blank)
    .replace(/^import\s+['"][^'"]+['"];?[ \t]*$/gm, blank)
    .replace(/^export\s*\{[^}]*\}(?:\s*from\s*['"][^'"]+['"])?;?[ \t]*$/gm, blank)
    .replace(/^export\s+(?:default\s+)?/gm, '');
}
