// The rules about a file rather than a line of code (docs/new-code.md): its type, and how a lint rule is switched off in
// it. Read as text, because a switched-off lint rule cannot report on itself.
import fs from 'node:fs';
import path from 'node:path';

const SILENCER = /(?:eslint|oxlint|stylelint)-disable(?:-next-line|-line)?\b([^\n]*)/g;

const lineOf = (text, at) => text.slice(0, at).split('\n').length;

/** `// oxlint-disable-next-line react/no-danger -- why`: one line, one named rule, a reason. */
function silencerProblem(match, rest) {
  if (!/-(next-)?line\b/.test(match)) return 'Switch a rule off for one line, never a whole file.';
  const [rule, reason = ''] = rest.replace(/\*\/.*$/, '').split(/\s--\s/);
  if (!rule.trim()) return 'Name the rule that is switched off.';
  if (reason.trim().length < 10) return 'Say why the rule is switched off, after " -- ".';
  return null;
}

export function structureProblems(root, files) {
  const out = [];
  for (const file of files) {
    if (/\.(js|jsx|mjs|cjs)$/.test(file)) out.push(`${file}: New code is TypeScript (.ts or .tsx).`);
    if (!/\.(ts|tsx|css)$/.test(file)) continue;
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const m of text.matchAll(SILENCER)) {
      const problem = silencerProblem(m[0], m[1]);
      if (problem) out.push(`${file}:${lineOf(text, m.index)}: ${problem}`);
    }
  }
  return out;
}
