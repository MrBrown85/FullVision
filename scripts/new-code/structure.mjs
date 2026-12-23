// The rules about a file rather than a line of code (docs/new-code.md): its name, its test or story, and what its comments may
// say. Read as text, because a switched-off lint rule cannot report on itself.
import fs from 'node:fs';
import path from 'node:path';

const VAGUE = /^(utils?|helpers?|misc|common|stuff|lib)$/i;
const SILENCER = /(?:eslint|oxlint|stylelint)-disable(?:-next-line|-line)?\b([^\n]*)/g;
const TEMPORARY = /\bTEMPORARY\b([^\n]*)/g;

const lineOf = (text, at) => text.slice(0, at).split('\n').length;

/** `// oxlint-disable-next-line react/no-danger -- why`: one line, one named rule, a reason. */
function silencerProblem(match, rest) {
  if (!/-(next-)?line\b/.test(match)) return 'Switch a rule off for one line, never a whole file.';
  const [rule, reason = ''] = rest.replace(/\*\/.*$/, '').split(/\s--\s/);
  if (!rule.trim()) return 'Name the rule that is switched off.';
  if (reason.trim().length < 10) return 'Say why the rule is switched off, after " -- ".';
  return null;
}

function temporaryProblem(rest, today) {
  const until = /^ until (\d{4}-\d{2}-\d{2}): \S/.exec(rest);
  if (!until) return 'Write a temporary switch as "TEMPORARY until YYYY-MM-DD: what it is for".';
  if (until[1] < today) return `This temporary switch ended on ${until[1]}. Take it out.`;
  return null;
}

/** The test a page rule must have: features/x/model/rows.ts is tested by features/x/tests/rows.test.ts. */
const testFor = file => file.replace(/\/model\/(.*)\.ts$/, '/tests/$1.test.ts');

/** The catalogue story a shared part must have: ui/Box.tsx is shown by ui/Box.stories.tsx. */
const storyFor = file => file.replace(/\.tsx$/, '.stories.tsx');

export function structureProblems(root, files, today = new Date().toLocaleDateString('en-CA')) {
  const out = [];
  for (const file of files) {
    const name = path.basename(file).split('.')[0];
    if (
      VAGUE.test(name) ||
      file
        .split('/')
        .slice(0, -1)
        .some(d => VAGUE.test(d))
    )
      out.push(`${file}: Name a file for what it does, not "${name}".`);
    if (/\.(js|jsx|mjs|cjs)$/.test(file)) out.push(`${file}: New code is TypeScript (.ts or .tsx).`);
    if (/^features\/[^/]+\/model\//.test(file)) {
      if (!file.endsWith('.ts')) out.push(`${file}: A model/ holds page rules only, in .ts files.`);
      else if (!files.includes(testFor(file))) out.push(`${file}: A page rule needs its test, ${testFor(file)}.`);
    }
    if (/^ui\/.*(?<!\.stories)\.tsx$/.test(file) && !files.includes(storyFor(file)))
      out.push(`${file}: A shared part needs its story in the catalogue, ${storyFor(file)}.`);
    if (!/\.(ts|tsx|css)$/.test(file)) continue;
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const m of text.matchAll(SILENCER)) {
      const problem = silencerProblem(m[0], m[1]);
      if (problem) out.push(`${file}:${lineOf(text, m.index)}: ${problem}`);
    }
    for (const m of text.matchAll(TEMPORARY)) {
      const problem = temporaryProblem(m[1], today);
      if (problem) out.push(`${file}:${lineOf(text, m.index)}: ${problem}`);
    }
  }
  return out;
}
