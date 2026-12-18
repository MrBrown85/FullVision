import { readFileSync } from 'node:fs';
import { codeOf } from '../source-code.mjs';
for (const f of process.argv.slice(2)) {
  const source = readFileSync(f, 'utf8');
  const code = f.endsWith('.d.ts') ? '' : codeOf(f, source);
  const types = source.replace(/\S/g, (c, at) => (code[at] === c ? ' ' : c)).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, m => m.replace(/\S/g, ' '));
  const lines = types.split('\n'); const src = source.split('\n');
  lines.forEach((l, i) => { if (/(?<![\w$.'"-])any(?![\w$'"-])/.test(l)) console.log(f + ':' + (i + 1) + ': ' + src[i].trim().slice(0, 170)); });
}
