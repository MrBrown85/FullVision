// Say This: the bank's sentence for one fact, the least used in the class first, and the other ways to say one that is in
// the comment. Each is filled from the student's own record, or it isn't offered.
import type { BankSentence, Context } from '../../../data-api/commentEngine.ts';
import { commentBank, engine, slotOf } from '../../../data-api/commentEngine.ts';
import { contextFor } from '../../../data-api/commentFacts.ts';
import type { Desk } from './desk.ts';
import type { BoxKey } from './parts.ts';
import { BOX_STEPS, factKeysOf, isBestPiece } from './parts.ts';
import { quotesOf } from './quotes.ts';
import type { Row } from './rows.ts';
import { bankRow, closeRow, stepNamed } from './rows.ts';

/** Which fact: a "comp:" or "work:" and its id, or '' for whatever the box has to say. */
export interface SayThis {
  readonly box: BoxKey;
  readonly fact: string;
}

type Uses = Readonly<Record<string, number>>;

const idIn = (fact: string): string => fact.slice(fact.indexOf(':') + 1);

/** The facts read with this skill as the strength or the next step, or this piece as the best. */
function contextNaming(desk: Desk, box: BoxKey, fact: string): Context | null {
  const { place, facts, saved, context } = desk;
  if (!fact) return context;
  if (box === 'best') return contextFor(place, { ...facts, bestPickId: idIn(fact) }, saved);
  const skill = facts.comps.find(({ id }) => id === idIn(fact));
  if (!skill) return null;
  if (box === 'strength') return contextFor(place, { ...facts, strengthPickId: skill.id }, saved);
  if (box !== 'next') return context;
  const named = commentBank().skillFor(facts, skill);
  if (!named) return null;
  const rests = { ...context._facts, nextSkill: [fact] };
  return Object.assign({}, context, { nextSkill: named.skill, levelStep: '', _facts: rests });
}

/** The context a sentence was filled from: one that names the skill it does. */
export function contextOfRow(desk: Desk, row: Row, box: BoxKey): Context {
  const skill = factKeysOf(row).find(key => key.startsWith('comp:'));
  const isNamed = box === 'strength' || row.step === 'nextStep';
  return (skill && isNamed && contextNaming(desk, box, skill)) || desk.context;
}

function fitting(sentences: readonly BankSentence[], desk: Desk, context: Context, fact: string): BankSentence[] {
  const taken = new Set(desk.rows.map(({ id }) => id));
  return sentences.filter(
    each =>
      !taken.has(each.id) &&
      commentBank().fits(each, context) &&
      (!fact || engine().provenanceOf(each, context).factKeys.includes(fact)),
  );
}

export const leastUsed = <T extends { readonly id: string }>(uses: Uses, list: readonly T[]): T[] =>
  [...list].sort((a, b) => (uses[a.id] ?? 0) - (uses[b.id] ?? 0));

/** The sentence Say This would add, as a row. Null when the bank has none for the fact. */
export function sentenceFor(desk: Desk, { box, fact }: SayThis, uses: Uses): Row | null {
  if (box === 'voice') {
    const answer = desk.answers.find(({ key }) => key === fact);
    return (answer && quotesOf({ name: desk.facts.name, pronouns: desk.facts.pronouns }, answer)[0]) ?? null;
  }
  if (fact === 'close') return closeSentence(desk);
  const context = contextNaming(desk, box, fact);
  if (!context) return null;
  for (const step of BOX_STEPS[box] ?? []) {
    const best = fitting(commentBank().stepPool(step, context), desk, context, fact);
    const every = engine()
      .bankSentences()
      .filter(each => commentBank().stepOf(each) === step);
    const [first] = leastUsed(uses, best.length ? best : fitting(every, desk, context, fact));
    if (first) return { ...bankRow(first, context, step, desk.rows.length === 0), isPicked: true };
  }
  return null;
}

/** The next letter, when the student is close enough to it for the comment to say so: "a B". Null when not, or once the
    comment says it. */
export function closeTo({ facts, path, rows }: Desk): string | null {
  const next = facts.grade.mode === 'proficiency' || path ? null : commentBank().closeTo(facts.grade);
  return next && !rows.some(({ text }) => /\bclose to\b/i.test(text)) ? next.letter : null;
}

function closeSentence(desk: Desk): Row | null {
  const letter = closeTo(desk);
  if (!letter) return null;
  const words = { id: 'close', group: '', text: `{He} [is|are] close to ${engine().aOrAn(letter)}.` };
  return closeRow(letter, engine().fillSentence(words, desk.context));
}

/** Another wording, and how many classmates have it. */
export interface OtherWay {
  readonly row: Row;
  readonly uses: number;
}

const MOST_WAYS = 4;
/** Each stays with its own: one of these never gives way to a sentence about a single habit. */
const HABIT_GROUPS = ['Habits in Class', 'More Habits in Class', 'Habits That Would Help'];

function isAnother(each: BankSentence, own: BankSentence, step: CbStepDef, context: Context): boolean {
  const claimsOf = (sentence: BankSentence) => [...(sentence.claims ?? [])].sort().join();
  const { prefer, never = [] } = step;
  const needs = each.needs ?? [];
  if (each.id === own.id || each.part !== step.part || !step.groups?.includes(each.group)) return false;
  if (own.habit && (each.habit !== own.habit || each.level !== own.level)) return false;
  if (HABIT_GROUPS.includes(own.group) && each.group !== own.group) return false;
  if (!commentBank().fits(each, context) || claimsOf(each) !== claimsOf(own)) return false;
  const isLeftOut = typeof prefer === 'string' && slotOf(context, prefer) !== '' && !needs.includes(prefer);
  return !isLeftOut && !needs.some(need => never.includes(need));
}

/** Up to four more of the bank's sentences for the same fact, least used first, and last the bank's own wording of one
    the teacher changed. */
export function otherWays(desk: Desk, row: Row, box: BoxKey, uses: Uses): readonly OtherWay[] {
  if (row.words) {
    const answer = desk.answers.find(({ key }) => key === row.words);
    const quotes = answer ? quotesOf({ name: desk.facts.name, pronouns: desk.facts.pronouns }, answer) : [];
    return quotes.filter(({ text }) => text !== row.text).map(quote => ({ row: quote, uses: 0 }));
  }
  const [own, step] = [row.sentence, row.step ? stepNamed(row.step) : undefined];
  if (!own || !step || step.line) return [];
  const context = contextOfRow(desk, row, box);
  const taken = new Set(desk.rows.map(({ id }) => id));
  const others = engine()
    .bankSentences()
    .filter(each => !taken.has(each.id) && isAnother(each, own, step, context));
  const isFirst = desk.rows[0] === row;
  const said = (sentence: BankSentence, count: number): OtherWay => ({
    row: { ...bankRow(sentence, context, step.key, isFirst), isPicked: true },
    uses: count,
  });
  const ways = leastUsed(uses, others).slice(0, MOST_WAYS);
  return [...ways.map(each => said(each, uses[each.id] ?? 0)), ...(row.isEdited ? [said(own, 0)] : [])];
}

/** The best-piece sentence with another piece in it: the same one when it still fits, else the first that does. */
export function namingPiece(desk: Desk, row: Row, fact: string, uses: Uses): Row | null {
  const context = contextNaming(desk, 'best', fact);
  if (!context || !row.sentence || !isBestPiece(row)) return null;
  const step = stepNamed('example');
  const own = row.sentence;
  const isFit = commentBank().fits(own, context);
  const others =
    isFit || !step
      ? []
      : engine()
          .bankSentences()
          .filter(each => isAnother(each, own, step, context));
  const sentence = isFit ? own : leastUsed(uses, others)[0];
  return sentence ? { ...bankRow(sentence, context, 'example', desk.rows[0] === row), isPicked: true } : null;
}
