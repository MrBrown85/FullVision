// The full titles of the tests in a file, read from its code and never by running it.
import { readFileSync } from 'node:fs';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

/** it(…), test.fails(…), it.each(…)(…), test.each`…`(…). */
function isTest(callee) {
  if (callee.type === 'Identifier') return callee.name === 'it' || callee.name === 'test';
  const of = { MemberExpression: 'object', CallExpression: 'callee', TaggedTemplateExpression: 'tag' }[callee.type];
  return of !== undefined && isTest(callee[of]);
}

/** A title with something put into it is as it is written: `${who} sees only theirs`. */
export function titlesIn(file) {
  const text = readFileSync(file, 'utf8');
  const titles = [];
  walk.simple(acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true }), {
    CallExpression({ callee, arguments: [title, ...rest] }) {
      if (!rest.length || !isTest(callee)) return;
      if (title.type === 'Literal' && typeof title.value === 'string') titles.push(title.value);
      if (title.type === 'TemplateLiteral') titles.push(text.slice(title.start + 1, title.end - 1));
    },
  });
  return titles;
}
