// scripts/source-type.mjs: whether a browser file is a classic script or a module
// (docs/plans/es-modules-plan.md, "The Bridge"). Every tool that parses app files asks here, so a file that
// gains `import` or `export` is read as a module everywhere at once.
import * as acorn from 'acorn';

/** 'module' when the text has an import or export statement, else 'script'. A cheap look first; the parse decides. */
export function sourceTypeOf(src) {
  if (!/^\s*(?:import|export)\b/m.test(src)) return 'script';
  try {
    acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true });
    return 'script';
  } catch {
    return 'module';
  }
}
