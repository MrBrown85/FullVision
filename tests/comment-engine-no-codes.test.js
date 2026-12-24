/**
 * A comment is read by a family, so nothing in it may be one of the bank's codes, a standard's code or an id. A skill in the
 * bank's own words can hold the student's pronouns and a verb ("form {his} own answers"): 322 of the 1,862 course sets do.
 * Today's engine puts those in as they stand; the new
 * apps reach it through shared/comment-engine.ts, which fills them. Drafts, and every sentence Browse offers, over Demo Mode's class in
 * each grading style and term, the made-up classes the printed report is held to, and Demo Mode's class linked to every
 * course set that holds a code.
 */
import './setup.js';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bankSentences,
  CommentBank,
  CommentRealiser,
  contextOf,
  fillSentence,
  saidOf,
  SkillWords,
} from '../shared/comment-engine.ts';
import { appSource } from './helpers/app-source.js';
import { makeClass, STYLES } from './helpers/report-card-classes.js';

const { sets, competencies } = JSON.parse(readFileSync('data/bc-curriculum-sets.json', 'utf-8'));
const CODE = [
  /[{}[\]|]/, // {his}, [has|have]
  /\b(?:undefined|null|NaN)\b/,
  /\bbc\.\w+|\b(?:custom|tag|sec)_\w|\b[0-9a-f]{8}-[0-9a-f]{4}/, // an id
  /\b[A-Z]{1,5}\d+\b|\b\d+(?:\.\d+)+\b/, // QP2, 7.1.3
];
const HABITS = { completes: 4, ready: 3, others: 2, part: 4, feedback: 3, devices: 4 };
const HER = { subj: 'she', obj: 'her', poss: 'her', refl: 'herself' };
const THEM = { subj: 'they', obj: 'them', poss: 'their', refl: 'themselves' };

/** Every sentence of the class's drafts, and every one Browse offers, that holds a code. */
function codesIn(cid, terms) {
  const said = new Set();
  for (const term of terms) {
    setActiveTerm(cid, term);
    for (const student of getStudents(cid)) {
      const ctx = contextOf(CommentBank.facts(cid, student, `term-${term ?? 1}`), { habits: HABITS });
      for (const seed of [1, 2])
        CommentRealiser.sentences(CommentBank.draft(ctx, { seed }).text).forEach(s => said.add(s));
      for (const s of [...bankSentences(), ...ctx._extra]) if (CommentBank.fits(s, ctx)) said.add(fillSentence(s, ctx));
    }
  }
  expect(said.size).toBeGreaterThan(terms.length);
  return [...said].filter(s => CODE.some(code => code.test(s)));
}

const wasDemo = window.isDemoMode;
beforeAll(async () => {
  runInThisContext(appSource('shared/seed-data.js'));
  window.isDemoMode = () => true;
  seedIfNeeded();
});
afterAll(() => {
  window.isDemoMode = wasDemo;
  localStorage.clear();
});

describe('no code reaches a comment', () => {
  it('in Demo Mode, in every grading style and term', () => {
    for (const gradingSystem of STYLES) {
      updateCourse('sci8', { gradingSystem, gradeLevel: '10' });
      clearProfCache();
      expect(codesIn('sci8', [null, 1, 2]), gradingSystem).toEqual([]);
    }
  });

  it('in the made-up classes the printed report is held to', { timeout: 120000 }, () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const cid = makeClass(seed, { size: 3 });
      expect(codesIn(cid, [null, 2]), `class ${seed}`).toEqual([]);
    }
  });

  it('in a class linked to any course set whose words hold one', { timeout: 180000 }, () => {
    const hasCode = ({ phrase, next_steps }) => [phrase, ...Object.values(next_steps)].some(t => /[{[]/.test(t));
    const one = new Map(Object.entries(competencies).map(([id, key]) => [key, id]));
    const ids = Object.keys(sets)
      .filter(key => hasCode(sets[key]) && !sets[key].sensitive)
      .map(key => one.get(key));
    expect(ids.length).toBeGreaterThan(300);
    const map = JSON.stringify(getLearningMap('sci8'));
    const everyone = getStudents('sci8');
    const few = [everyone[0], everyone[3], everyone[9]].map((s, i) => ({
      ...s,
      pronouns: ['she/her', 'they/them', 'he/him'][i],
    }));
    saveStudents('sci8', few);
    for (let at = 0; at < ids.length; at += 6) {
      const linked = JSON.parse(map);
      linked.sections.forEach((section, i) => {
        section.tags[0].bank_id = ids[(at + i) % ids.length];
      });
      saveLearningMap('sci8', linked);
      clearProfCache();
      expect(codesIn('sci8', [null]), ids.slice(at, at + 6).join()).toEqual([]);
    }
    saveLearningMap('sci8', JSON.parse(map));
    saveStudents('sci8', everyone);
  });
});

/** A student strong in one competency and working on another, both from the BC bank or both the teacher's own. */
function facts(pronouns, [strong, low]) {
  const comp = (id, [name, bankId], level) => ({
    ...{ id, name, bankId, level, start: level, now: level, iCans: [] },
    scores: [1, 2, 3].map(i => ({ id: `${id}w${i}`, d: `2026-10-0${i}`, v: level, title: `${name} ${i}` })),
  });
  const comps = [comp('c1', strong, 4), comp('c2', low, 2)];
  return {
    ...{ cid: 'codes', sid: 's1', name: 'Ava', first: 'Ava', course: 'Dance 10', family: 'arts' },
    ...{ pronouns, pronounsOnFile: true, comps, habits: HABITS, voice: {}, confidence: [] },
    work: comps.flatMap(({ scores }) => scores.map(s => ({ ...s, pct: null, note: '' }))),
    record: { total: 6, handed: 6, late: 0, missing: 0 },
    notHandedIn: { count: 0, titles: [], groups: [] },
    ...{ overall: 3, standing: 'Proficient', letter: '', grade: { mode: 'proficiency', pieces: [] } },
    levelText: () => 'Proficient',
    ...{ enrolled: '', classStart: '', termStart: '' },
    classLines: { support: [], pick: null, closing: '', late: '' },
  };
}
const idOf = key => Object.keys(competencies).find(id => competencies[id] === key);
const OWN = 'arts-aesthetic-questions--develop|all'; // form {his} own answers …; test {his} answers …

describe('the words the code stood for', () => {
  const linked = pronouns =>
    facts(pronouns, [
      ['Aesthetics', idOf(OWN)],
      ['Technique', idOf(OWN)],
    ]);
  const frame = () => bankSentences().find(({ text }) => text.includes('{levelStep}'));

  it('are the student’s pronouns, with the verb that goes with them', () => {
    const said = p => fillSentence(frame(), contextOf(linked(p), { habits: HABITS }));
    expect(said(HER)).toContain('support her answer to a question about art with a reason');
    expect(said(THEM)).toContain('support their answer to a question about art with a reason');
    expect(SkillWords.say('use what {he} [has|have] learned', THEM)).toBe('use what they have learned');
    expect(SkillWords.say('use what {he} [has|have] learned', HER)).toBe('use what she has learned');
  });

  it('are read back as the bank has them, so new pronouns go in and the claim still holds', () => {
    const [her, them] = [HER, THEM].map(p => contextOf(linked(p), { habits: HABITS }));
    const text = fillSentence(frame(), her);
    const { levelStep } = CommentBank.valuesIn(frame(), text);
    expect(levelStep).toBe(her.levelStep);
    const toks = CommentRealiser.tokens(frame().text, slot => (slot === 'levelStep' ? levelStep : ''));
    expect(CommentRealiser.render(toks, { name: 'Ava', p: THEM }, { named: true })).toBe(fillSentence(frame(), them));
  });

  it('are left out, with their sentence, when one can’t be filled', () => {
    const [, row] = [0, BANK_SETS.ids[idOf(OWN)]];
    const was = [...BANK_SETS.rows[row]];
    try {
      BANK_SETS.rows[row][3] = 'support {his} answer to {question}';
      BANK_SETS.rows[row][1] = 'form {opinion} about art';
      const ctx = contextOf(linked(HER), { habits: HABITS });
      const said = CommentBank.draft(ctx, { seed: 1 }).text;
      expect([ctx.levelStep, ctx.nextSkill, ctx.strengths]).toEqual(['', '', '']);
      expect(said).not.toMatch(/[{}[\]|]|support her answer to/);
    } finally {
      BANK_SETS.rows[row] = was;
    }
  });
});

it('a competency named only by a standard’s code is never named', () => {
  for (const name of ['QP2', '7.1.3', 'PA-3', 'A1 Evidence', 'custom_x1']) {
    const ctx = contextOf(
      facts(HER, [
        [name, null],
        [name, null],
      ]),
      { habits: HABITS },
    );
    expect([ctx.hiComp, ctx.altComp, ctx.pieceComp], name).toEqual(['', '', '']);
    expect(CommentBank.draft(ctx, { seed: 1 }).text).not.toContain(name.toLowerCase());
  }
  const named = contextOf(
    facts(HER, [
      ['Costume Records', null],
      ['Prop Lists', null],
    ]),
    { habits: HABITS },
  );
  expect([named.hiComp, named.altComp, named.pieceComp]).toContain('costume records');
});

it('a teacher’s own sentence is matched to a skill as the comment says it', () => {
  const ctx = contextOf(
    facts(HER, [
      ['Aesthetics', idOf(OWN)],
      ['Technique', idOf(OWN)],
    ]),
    { habits: HABITS },
  );
  expect(saidOf(ctx, HER).nextSkill).toBe('form her own answers to questions about beauty and what makes art matter');
});
