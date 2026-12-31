/**
 * A change sent to live must reach PostgreSQL exactly as written (database/changes/).
 *
 * On Nov 18, 2026 one file was sent to live twice and refused itself both times: the route it is sent through turns every
 * backslash, small u and four hex digits in the SQL text into the real character before PostgreSQL sees it. A function
 * whose body held such an escape therefore landed with other text. So a change file holds no backslash-u-four-hex, no
 * backslash-u-brace, and no byte but printable ASCII and newline.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';

const changes = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'database', 'changes');

const BS = String.fromCharCode(92);
const ESCAPE = new RegExp(BS + BS + 'u([0-9a-fA-F]{4}|' + BS + '{)');
const UNSAFE_BYTE = /[^\x20-\x7e\n]/;

const problems = text =>
  text.split('\n').flatMap((line, i) => (ESCAPE.test(line) || UNSAFE_BYTE.test(line) ? [i + 1] : []));

describe('change files reach live as written', () => {
  it('no change holds an escape or a byte the route would change', () => {
    const files = readdirSync(changes).filter(f => f.endsWith('.sql'));
    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap(f => problems(readFileSync(join(changes, f), 'utf8')).map(n => f + ':' + n))).toEqual([]);
  });

  it('would have failed on an escape and on a byte outside ASCII', () => {
    expect(problems("select '" + BS + "u200b';\nselect 'é';\nselect '" + BS + "s+';")).toEqual([1, 2]);
  });
});
