/// <reference path="../types/comment-bank-shapes.d.ts" />
/// <reference path="../types/batch17-shapes.d.ts" />
/* comment-engine.ts: the way the rebuilt Reporting page (data-api/commentEngine.ts) reaches today's comment engine, which
   stays in teacher/ and is unchanged. Everything it reads is loaded here, in the order teacher/entry.js has it: the
   engine, its words and the teacher's own sentences.

   All of the wording is loaded before any is handed over. Today's page starts without the course sets, and until they land
   nothing says which competencies are sensitive. */
import './report-scores.ts';
import './questionnaire-templates.ts';
import './questionnaires.ts';
import './student-voice.ts';
import '../teacher/report-blocks.ts';
import '../teacher/grade-report.ts';
import '../teacher/report-response.ts';
import '../teacher/report-sheets.ts';
import '../teacher/report-legend.ts';
import '../teacher/report-student-page.ts';
import './bank-comment.js';
import './bank-sets.js';
import './comment-bank.js';
import '../teacher/comment-realiser.ts';
import { CommentLint } from '../teacher/comment-lint.ts';
import '../teacher/comment-bank-habits.ts';
import { CommentBank } from '../teacher/comment-bank.ts';
import { ReportBlocks } from '../teacher/report-blocks.ts';
import { ReportOne } from '../teacher/report-one.ts';
import type { QnBrowseSentence } from '../teacher/report-qn-browse-cases.ts';
import { ReportQnBrowseCases } from '../teacher/report-qn-browse-cases.ts';

import { CommentRealiser } from '../teacher/comment-realiser.ts';
import { SKILL_NEEDS } from './comment-bank-format.ts';
import { SkillWords } from './comment-skill-words.ts';

export { CommentBank, CommentRealiser, ReportBlocks, SkillWords };
export { PersonalBank } from '../teacher/comment-personal.ts';

/* A skill in the bank's own words can hold the student's pronouns ("form {his} own answers"). The engine puts it in as it
   stands, codes and all, so here, for the new apps, what it is asked to fill is a template too. */
const { tokens, render } = CommentRealiser;
type Toks = ReturnType<typeof tokens>;
/** The best piece's sentence comes made, with its skill after "can". */
const filled = (toks: Toks): Toks =>
  toks.flatMap(tok => (typeof tok === 'string' && /^ can /.test(tok) && SkillWords.hasCode(tok) ? tokens(tok) : [tok]));
CommentRealiser.tokens = (text, get) =>
  tokens(text, slot => {
    const value = get?.(slot);
    if (Array.isArray(value)) return filled(value as Toks);
    return SkillWords.isSkill(slot) && SkillWords.hasCode(value) ? tokens(value) : value;
  });
CommentRealiser.render = (toks, who, state) => render(toks && filled(toks), who, state);
const { valuesIn } = CommentBank;
CommentBank.valuesIn = (sentence, text) => {
  const values = valuesIn(sentence, text);
  const inBank = (slot: string, words: string) =>
    SkillWords.asInBank(slot, words, window.BANK_SETS?.rows, ReportBlocks.PRONOUN_SETS);
  return values && Object.fromEntries(Object.entries(values).map(([slot, words]) => [slot, inBank(slot, words)]));
};

type Slots = CbCtx & Record<string, unknown>;
/** What the sentences are filled from. A skill with a code no student fills, or a competency named by a standard's code, is
    '' here, so the sentences that need it are left out. */
export function contextOf(facts: CbFacts, picks: CbPicks): CbCtx {
  const isCode = ({ name }: CbComp) => SkillWords.isCodeLabel(name || '');
  const comps = facts.comps.some(isCode)
    ? facts.comps.map(comp => (isCode(comp) ? { ...comp, name: '' } : comp))
    : facts.comps;
  const context: Slots = CommentBank.context({ ...facts, comps }, picks);
  for (const slot of SKILL_NEEDS) if (!SkillWords.canSay(context[slot])) context[slot] = '';
  return context;
}
/** With each skill as this student's comment says it, to find in the teacher's own words. */
export function saidOf(context: CbCtx, pronouns: CbPronouns): CbCtx {
  const said: Slots = { ...context };
  for (const slot of SKILL_NEEDS) if (said[slot]) said[slot] = SkillWords.say(said[slot], pronouns);
  return said;
}
const bank = () => window.COMMENT_BANK as unknown as CbBank; // the file's own type is each sentence's, one by one
export const bankSentences = (): CbSentence[] => bank().sentences;
/** Sentences a saved comment may still hold. They are never offered. */
export const retiredSentences = (): CbSentence[] => bank().retired || [];
export const bankParts = (): CbBank['parts'] => bank().parts;

/* The rest give a type to what the engine takes from the realiser through window. */
export const fillSentence = (sentence: CbSentence, context: CbCtx, first = false): string =>
  CommentBank.fill(sentence, context, { first });
export const tokensOf = (sentence: CbSentence, context: CbCtx): CbTok[] =>
  CommentBank.sentenceTokens(sentence, context);
export const realise = (sentences: CbRaw[]): { text: string; sentences: { text?: string }[] } =>
  CommentBank.realise(sentences);
export const aOrAn = (words: string): string => CommentBank.aOrAn(words);
export const numberWords = (count: number): string => CommentBank.numberWords(count);
export const listOfWords = (words: string[]): string => CommentBank.list(words);
export const missingSentence = (missing: CbNotHandedIn): string => CommentBank.notHandedInSentence(missing);
export const requiredParts = (context: CbCtx): { key: string; label: string; id: string | null; text: string }[] =>
  CommentBank.requiredParts(context);
export const provenanceOf = (sentence: CbSentence, context: CbCtx): CbProv => CommentBank.provenance(sentence, context);
/** With the marks it was written with, in place of today's. */
export const provenanceWith = (sentence: CbSentence, context: CbCtx, values: CbValues): CbProv =>
  CommentBank.provenanceAs(sentence, context, values);
/** The words for a student with these on file ("she/her"), or they, them, their. */
export const pronounsFrom = (pronouns: string): CbPronouns => ReportBlocks.getPronouns({ pronouns } as FvStudent);
export const deadlineRange = (cid: string, today: string): { min?: string; max?: string } =>
  CommentBank.deadlineRange(cid, today);
/** "January 26", or '' */
export const deadlineText = (day: string): string => CommentBank.deadlineText(day);

const cases = ReportQnBrowseCases;
/** The cases a part's sentences are filed under, and the student's own among them. */
export const casesOf = (part: string): { id: string; label: string }[] => cases.browseCases(part);
export const casesOfSentence = (part: string, sentence: CbSentence): string[] =>
  cases.browseCase(part, sentence as QnBrowseSentence);
export const ownCases = (part: string, context: CbCtx): string[] => cases.browseOwn(part, context as QnCtx);
/** What fills a sentence shown under a case that isn't the student's: another letter's words. */
export const caseWords = (part: string, id: string, sentence: CbSentence): Record<string, string> | null =>
  cases._caseFill(part, id, sentence as QnBrowseSentence) as Record<string, string> | null;

/** The parts of the class's printed report in the order they print, by the teacher's own names, and the ones left off. */
export function reportParts(cid: string, setup: unknown) {
  const model = ReportOne.modelFor(setup as Parameters<typeof ReportOne.modelFor>[0]);
  const pages = ReportOne.FEEDBACK.map(({ key }) => key);
  const named = (key: string) => ({ key, name: model.titles[key] || ReportOne.label(key, cid) });
  const on = ReportOne.order(model).filter(key => ReportOne.available(key, cid));
  const off = ReportOne.offParts(model, cid).filter(key => key !== 'header');
  return {
    on: [...on, ...pages.filter(key => ReportOne.isOn(model, key))].map(named),
    off: [...off, ...pages.filter(key => !ReportOne.isOn(model, key))].map(named),
  };
}

/** What the comment says of a student's best piece, with the teacher's note on it or the skill it shows. */
export const bestPieceSentence = (student: unknown, piece: { title: string; note: string; skill: string }): string =>
  CommentBank.bestPieceSentence({ ...piece, ...CommentBank.studentRef(student as FvStudent) });
export const startsPastTense = (note: string): boolean => CommentLint.startsPastTense(note);
