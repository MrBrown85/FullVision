#!/usr/bin/env node
/* Builds the comment bank the app loads, shared/comment-bank.js, from data/comment-bank/.
 *
 *   order.json      the parts, and every set of sentences in the order the bank has them: Generate and Browse Sentences
 *                   take sentences in that order
 *   <part>/<group>  the sentences, in named sets; a big group has a file for each kind of class
 *   retired/        sentences no longer offered, which a saved comment may hold
 *   used-ids.json   ids of sentences that have left the bank: add an id here when you take its sentence out
 *
 * A file is { group, note, subjects, sets }, and a set { note, every, sentences }. `every` holds the fields all of its
 * sentences share, and `subjects` the kind of class all of the file's do. The fields and their values are declared in
 * shared/comment-bank-format.ts; anything else stops the build.
 *
 * Usage: node scripts/build-comment-bank.mjs */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import './student-math/window.mjs'; // the format reads the level words from a file that needs a window
import { CLAIMS, GROUPS, HABITS, NEEDS, ROLE_SLOTS, STORIES, SUBJECTS, WHEN } from '../shared/comment-bank-format.ts';

const DATA = fileURLToPath(new URL('../data/comment-bank/', import.meta.url));
export const BUILT = fileURLToPath(new URL('../shared/comment-bank.js', import.meta.url));

const read = name => JSON.parse(readFileSync(DATA + name, 'utf8'));
const has = (object, key) => Object.hasOwn(object, key);

/** One sentence as the app reads it: the fields it was written with, and those that follow from them. */
function sentence(file, set, { id, text, ...own }) {
  const { needs, when, ...rest } = { ...(file.subjects && { subjects: file.subjects }), ...set.every, ...own };
  const habit = when && HABITS.find(key => has(when, key));
  return {
    id,
    part: GROUPS[file.group],
    group: file.group,
    text,
    ...(needs && { needs }),
    ...(when && { when }),
    ...(when?.standing && { standing: when.standing }),
    ...(when?.nextSkill && { skill: when.nextSkill }),
    ...(habit && { habit, level: when[habit] }),
    ...rest,
  };
}

/** The bank as data/comment-bank/ has it now. */
export function readBank() {
  const order = read('order.json');
  const names = readdirSync(DATA, { recursive: true }).filter(name => /[\\/].*\.json$/.test(name));
  const files = new Map(names.map(name => [name.replaceAll('\\', '/').slice(0, -5), read(name)]));
  const inOrder = [...order.sentences, ...order.retired];
  const sets = [...files].flatMap(([name, file]) => Object.keys(file.sets).map(set => `${name}#${set}`));
  const lost = sets.filter(name => inOrder.filter(other => other === name).length !== 1);
  if (lost.length) throw new Error(`order.json must list each set once: ${lost.join(', ')}`);
  const take = list =>
    list.flatMap(name => {
      const [path, key] = name.split('#');
      const file = files.get(path);
      const set = file?.sets[key];
      if (!set) throw new Error(`order.json lists ${name}, which is not there`);
      return set.sentences.map(own => sentence(file, set, own));
    });
  return { parts: order.parts, sentences: take(order.sentences), retired: take(order.retired) };
}

const inList = list => value => list.includes(value);
const listFrom = list => value => Array.isArray(value) && value.every(inList(list));
const isText = value => typeof value === 'string' && value.trim() === value && value !== '';

/** What each field may be. `part`, `standing`, `skill`, `habit` and `level` are built from the others. */
const FIELDS = {
  id: value => /^[a-z]+\d+$/.test(value),
  part: isText,
  group: inList(Object.keys(GROUPS)),
  text: isText,
  needs: listFrom(NEEDS),
  when: value => Object.entries(value).every(([key, is]) => has(WHEN, key) && WHEN[key].includes(is)),
  standing: isText,
  skill: isText,
  habit: isText,
  level: Number.isInteger,
  subjects: listFrom(SUBJECTS),
  except: listFrom(SUBJECTS),
  story: inList(STORIES),
  maxWords: value => Number.isInteger(value) && value > 20,
  phone: inList([true]),
  afterEven: inList([true]),
  generate: inList([false]),
  claims: listFrom(CLAIMS),
  advises: inList([true]),
  src: isText,
};

/** A Grade sentence as it was worded before: its words alone, under the id the sentence still has. */
const isOldWording = s => s.group === 'Grade' && !has(s, 'claims') && !has(s, 'src');

/** Everything in a bank that breaks the format, in words. */
export function problems(bank, usedIds = read('used-ids.json').ids.flatMap(ids => ids.split(' '))) {
  const found = [];
  const live = new Set();
  for (const s of bank.sentences) {
    if (live.has(s.id)) found.push(`${s.id} is the id of two sentences`);
    if (usedIds.includes(s.id)) found.push(`${s.id} was the id of a sentence that has left the bank`);
    live.add(s.id);
  }
  const retired = new Set();
  for (const s of bank.retired) {
    if (retired.has(s.id)) found.push(`${s.id} is the id of two retired sentences`);
    if (live.has(s.id) && !isOldWording(s)) found.push(`${s.id} is the id of a retired sentence`);
    retired.add(s.id);
  }
  for (const s of [...bank.sentences, ...bank.retired]) {
    for (const [key, value] of Object.entries(s))
      if (!has(FIELDS, key) || !FIELDS[key](value)) found.push(`${s.id}: ${key} cannot be ${JSON.stringify(value)}`);
    if (bank.retired.includes(s) && isOldWording(s)) continue;
    for (const key of ['claims', 'src']) if (!has(s, key)) found.push(`${s.id} has no ${key}`);
    for (const [, slot] of String(s.text).matchAll(/\{(.*?)\}/g))
      if (!ROLE_SLOTS.includes(slot) && !s.needs?.includes(slot))
        found.push(`${s.id} prints {${slot}} without needing it`);
  }
  return found;
}

/** The module the app loads, one sentence to a line. */
export function bankModule(bank) {
  const lines = list => list.map(item => `    ${JSON.stringify(item)},\n`).join('');
  return `/* The built-in comment bank. Built by scripts/build-comment-bank.mjs from data/comment-bank/; do not edit. */
export var COMMENT_BANK = {
  parts: [
${lines(bank.parts)}  ],
  sentences: [
${lines(bank.sentences)}  ],
  // Never offered: a saved comment that holds one is still read and checked by it.
  retired: [
${lines(bank.retired)}  ],
};

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  COMMENT_BANK: { get: () => COMMENT_BANK, set: value => (COMMENT_BANK = value), configurable: true },
});
if (typeof window !== 'undefined') window.COMMENT_BANK = COMMENT_BANK;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bank = readBank();
  const found = problems(bank);
  if (found.length) {
    console.error(found.join('\n'));
    process.exit(1);
  }
  writeFileSync(BUILT, bankModule(bank));
  console.log(`${bank.sentences.length} sentences and ${bank.retired.length} retired.`);
}
