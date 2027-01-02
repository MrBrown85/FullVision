// The live database's changes, one numbered file each in changes/ with its undo beside it, and what a database is like before
// and after each (shape.sql). Everything here is on a throwaway database (throwaway.mjs).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeBoth } from './move/tests/both.mjs';
import { putInStays } from './move/tests/stays.mjs';
import { ask } from './throwaway.mjs';

const read = name => readFileSync(join(import.meta.dirname, name), 'utf8');

/** Each change's file name without its ending, oldest first. */
export const CHANGES = readdirSync(join(import.meta.dirname, 'changes'))
  .filter(name => name.endsWith('.sql') && !name.endsWith('-undo.sql'))
  .map(name => name.slice(0, -'.sql'.length))
  .sort();
export const SHAPE = read('shape.sql');
/** The database as it was before the first change. */
export const BASELINE = read('changes/000-baseline.txt').trimEnd();

/** Makes what the files say is live: today's tables, the new ones beside them, the move, the account functions (stays/) and the jobs. */
export async function makeLive() {
  const stop = makeBoth();
  try {
    await putInStays();
    await ask(read('jobs.sql'));
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}
export const shape = () => ask(SHAPE);
export const make = change => ask(read(`changes/${change}.sql`));
export const undo = change => ask(read(`changes/${change}-undo.sql`));

/** A shape's things by name: "functions fv.exchange" to the start of its md5. @param {string} text */
const things = text =>
  new Map(
    text
      .trim()
      .split('\n')
      .flatMap(line => {
        const [kind, rest] = line.split(': ');
        return rest.split(' ').map(each => /** @type {[string, string]} */ ([`${kind}.${each.split('=')[0]}`, each]));
      }),
  );

/** What differs between two shapes, a line each. The jobs are left out when either was not let read them. */
export function differences(expected, found) {
  const [a, b] = [things(expected), things(found)];
  const unread = [a, b].some(each => each.has('jobs.not-read'));
  return [...new Set([...a.keys(), ...b.keys()])]
    .filter(name => a.get(name) !== b.get(name) && !(unread && name.startsWith('jobs.')))
    .sort()
    .map(name => `${name}: ${!b.has(name) ? 'missing' : a.has(name) ? 'different' : 'not in the files'}`);
}
