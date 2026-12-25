// scripts/prove/records.mjs: the proofs kept in the repository (scripts/prove.mjs): one file a test file, at the same
// path under proofs/, one entry a test. Sorted and laid out the way Prettier leaves them, so branches seldom clash.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, hashOf, lineOf } from './fault.mjs';

const FOLDER = 'proofs';
const fileFor = test => path.join(ROOT, FOLDER, test + '.json');
const sorted = record =>
  Object.fromEntries(
    Object.keys(record)
      .filter(key => record[key] !== undefined)
      .sort()
      .map(key => [key, record[key]]),
  );

function readFile(test) {
  const file = fileFor(test);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { proofs: {}, test };
}

/** Every proof kept, or those of the test files named: [{ test, name, ...entry }]. */
export function readAll(only = []) {
  const folder = path.join(ROOT, FOLDER);
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter(file => file.endsWith('.json'))
    .map(file => file.slice(0, -'.json'.length))
    .filter(test => !only.length || only.includes(test))
    .sort()
    .flatMap(test => Object.entries(readFile(test).proofs).map(([name, entry]) => ({ ...entry, test, name })));
}

/**
 * Keeps one entry. A fault that proved nothing never takes the place of a different one that did. Returns the file
 * written, or null when the earlier proof was left.
 */
export function save(test, name, entry) {
  const kept = readFile(test);
  const earlier = kept.proofs[name];
  const sameFault = earlier && JSON.stringify(earlier.fault) === JSON.stringify(sorted(entry.fault));
  if (earlier?.result === 'proved' && entry.result !== 'proved' && !(sameFault && earlier.source === entry.source))
    return null;
  kept.proofs[name] = sorted({ ...entry, fault: sorted(entry.fault) });
  const file = fileFor(test);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ proofs: sorted(kept.proofs), test }, null, 2) + '\n');
  return path.relative(ROOT, file);
}

/** 'fresh' (both files are what they were), 'stale' (one changed) or 'broken' (the fault has nowhere to go). */
export function standing({ test, source, fault, testHash, sourceHash }) {
  const there = file => fs.existsSync(path.join(ROOT, file));
  if (!there(test) || !there(source) || !lineOf(source, fault)) return 'broken';
  return hashOf(test) === testHash && hashOf(source) === sourceHash ? 'fresh' : 'stale';
}
