// No block of code is written in two files (docs/new-code.md). A builder who can't see another's page writes the same
// twenty lines again; this finds them. Read as text, trimmed, so a copy is caught wherever it sits and however deep.
import fs from 'node:fs';
import path from 'node:path';

/* At 6, two pages that hand one shared part the same four props would be told to share it. */
const RUN = 8;

/* A test or a story may repeat its set-up. */
const COMPARED = /^(?!.*(\/tests\/|\.(test|stories)\.)).*\.tsx?$/;
/* From the start of a line, so the /* in a string such as 'image/*' opens nothing. */
const COMMENT = /^[ \t]*(?:\/\/.*|\{?\/\*[\s\S]*?\*\/\}?)/gm;
/* The whole statement: two files that need the same ten names from the door list them in the same order. */
const IMPORT = /^(?:import\s|export (?:type )?[{*])[^;]*;/gm;
const BRACKETS = /^[(){}[\];,]*$/;
/* `readonly width: number;`: a list of props says what a part takes, and two parts may take the same. */
const MEMBER = /^(?:readonly )?\w+\??: .*;$/;

const blank = text => text.replace(/[^\n]/g, '');

/** The lines that count, each with its number in the file. */
function codeOf(text) {
  return text
    .replace(COMMENT, blank)
    .replace(IMPORT, blank)
    .split('\n')
    .map((line, i) => ({ text: line.trim(), number: i + 1 }))
    .filter(line => !BRACKETS.test(line.text) && !MEMBER.test(line.text));
}

/** How many lines run the same from `i` in `a` and from `j` in `b`. */
function sameLines(a, i, b, j) {
  let n = 0;
  while (a[i + n] && a[i + n].text === b[j + n]?.text) n++;
  return n;
}

export function copyProblems(root, files) {
  const out = [];
  const first = new Map(); // every run of RUN lines, and where it was first seen
  for (const file of files.filter(f => COMPARED.test(f)).sort()) {
    const code = codeOf(fs.readFileSync(path.join(root, file), 'utf8'));
    for (let i = 0; i + RUN <= code.length; i++) {
      const run = code.slice(i, i + RUN).map(line => line.text);
      const key = run.join('\n');
      const seen = first.get(key);
      if (!seen) first.set(key, { file, code, i });
      // A copy longer than RUN is told once, from its first line.
      else if (seen.file !== file && !(i && code[i - 1].text === seen.code[seen.i - 1]?.text))
        out.push(
          `${file}:${code[i].number}: ${sameLines(code, i, seen.code, seen.i)} lines of code are also at ${seen.file}:${seen.code[seen.i].number}. Share it: move it to one place both can use.`,
        );
    }
  }
  return out;
}
