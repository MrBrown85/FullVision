// The reflection builder: the draft, what stops a save, and how questions move. A heading carries the questions under it.
import { isSame } from '../../../data-api/same.ts';
import { fieldsOf, listOf, textOf } from '../../../data-api/check.ts';
import type { OwnReflection, Reflection } from '../../../data-api/reflections.ts';
import type { OwnKind, ReflectQuestion } from '../../../data-api/reflectQuestions.ts';
import { newCardKey, OWN_KINDS, questionOf, toRow } from '../../../data-api/reflectQuestions.ts';
import { REFLECT_LABELS } from './reflectLabels.ts';

const KIND_NAMES: Readonly<Record<OwnKind, string>> = {
  choice: 'Choice',
  text: 'Text',
  rating: 'Rating',
  date: 'Date',
  ranking: 'Ranking',
  likert: 'Likert',
  section: 'Heading',
};
export const KIND_CHOICES = OWN_KINDS.map(id => ({ id, name: KIND_NAMES[id] }));

/** The most letters or lines each takes. */
export const MOST = {
  title: 120,
  about: 500,
  words: 1000,
  subtitle: 300,
  choice: 120,
  end: 60,
  choices: 20,
  items: 10,
  statements: 10,
  statement: 200,
  columns: 7,
  column: 40,
} as const;

interface SavedCard {
  readonly id: string;
  readonly kind: string;
}

export interface DraftCard extends ReflectQuestion {
  /** Its own, for as long as the draft is open. */
  readonly key: string;
  readonly hasSubtitle: boolean;
  /** What it was when it was saved, so a kind changed back is that question again. */
  readonly saved: SavedCard | null;
}

export interface ReflectDraft {
  /** '' for a new one. */
  readonly id: string;
  readonly title: string;
  readonly about: string;
  readonly closes: string;
  /** The closing date it was opened with: one gone by already stays. */
  readonly wasClosing: string;
  readonly wasOn: boolean;
  readonly hasAnswers: boolean;
  readonly cards: readonly DraftCard[];
  /** The one open to change, by key. */
  readonly open: string;
}

const STARTS: Readonly<Partial<Record<OwnKind, object>>> = {
  choice: { choices: ['', ''], multiple: false },
  ranking: { choices: ['', '', ''] },
  likert: { statements: [''], choices: ['Never', 'Sometimes', 'Usually', 'Always'] },
};

export const blankCard = (kind: OwnKind): DraftCard => ({
  ...questionOf({ kind, options: STARTS[kind] }),
  key: newCardKey(),
  hasSubtitle: kind === 'section',
  saved: null,
});

const draftCard = (question: ReflectQuestion): DraftCard => ({
  ...question,
  key: newCardKey(),
  hasSubtitle: Boolean(question.subtitle) || question.kind === 'section',
  saved: question.id ? { id: question.id, kind: question.kind } : null,
});

export function startDraft(reflection: Reflection | null): ReflectDraft {
  if (!reflection) {
    const first = blankCard('choice');
    const blank = { id: '', title: '', about: '', closes: '', wasClosing: '', wasOn: false, hasAnswers: false };
    return { ...blank, cards: [first], open: first.key };
  }
  const { id, title, about, closes, state, hasAnswers, questions } = reflection;
  return {
    id,
    title,
    about,
    closes,
    hasAnswers,
    wasClosing: closes,
    wasOn: state === 'open' || state === 'upcoming',
    cards: questions.map(draftCard),
    open: '',
  };
}

const tidy = (list: readonly string[]) => list.map(each => each.trim()).filter(Boolean);

/** A card as it is saved: nothing blank in its lists. */
export const toQuestion = (card: DraftCard): ReflectQuestion => ({
  ...card,
  words: card.words.trim(),
  subtitle: card.hasSubtitle ? card.subtitle.trim() : '',
  choices: tidy(card.choices),
  statements: tidy(card.statements),
  columns: tidy(card.columns),
  low: card.low.trim(),
  high: card.high.trim(),
});

export const toOwn = (draft: ReflectDraft, isOn: boolean): OwnReflection => ({
  id: draft.id,
  title: draft.title.trim(),
  about: draft.about.trim(),
  closes: draft.closes,
  isOn,
  questions: draft.cards.map(toQuestion),
});

/** Whether anything a save would keep is different. */
export const isDraftChanged = (now: ReflectDraft, was: ReflectDraft): boolean => {
  const kept = (draft: ReflectDraft) => {
    const own = toOwn(draft, false);
    return { ...own, questions: own.questions.map(bare) };
  };
  return !isSame(kept(now), kept(was));
};
const bare = (question: ReflectQuestion) => ({ ...question, key: undefined, saved: undefined, hasSubtitle: undefined });

const hasTwice = (list: readonly string[]) => new Set(list.map(each => each.toLowerCase())).size < list.length;

function cardProblem(card: DraftCard): string {
  const { kind, words, choices, statements, columns } = toQuestion(card);
  if (!words) return kind === 'section' ? 'Write the heading.' : 'Write the question.';
  if (kind === 'choice' && choices.length < 2) return 'Give at least two options.';
  if (kind === 'choice' && hasTwice(choices)) return 'Two options say the same thing.';
  if (kind === 'ranking' && choices.length < 2) return 'Give at least two items to put in order.';
  if (kind === 'ranking' && hasTwice(choices)) return 'Two items say the same thing.';
  if (kind !== 'likert') return '';
  if (!statements.length || columns.length < 2) return 'Give at least one statement and two columns.';
  return hasTwice(statements) || hasTwice(columns) ? 'Two statements or two columns say the same thing.' : '';
}

export interface Problems {
  readonly title: string;
  readonly closes: string;
  readonly questions: string;
  /** By card key. */
  readonly cards: ReadonlyMap<string, string>;
}
/** What stops a save, or null. A closing date gone by is refused only when it is new. */
export function draftProblems(draft: ReflectDraft, today: string): Problems | null {
  const { title, closes, wasClosing, cards } = draft;
  const found = {
    title: title.trim() ? '' : REFLECT_LABELS.needsTitle,
    closes: closes && closes !== wasClosing && closes < today ? REFLECT_LABELS.needsDay : '',
    questions: cards.some(({ kind }) => kind !== 'section') ? '' : REFLECT_LABELS.needsQuestion,
    cards: new Map(cards.map(card => [card.key, cardProblem(card)] as const).filter(([, words]) => words)),
  };
  return found.title || found.closes || found.questions || found.cards.size ? found : null;
}

/** As it is kept on this device until it is saved or thrown away. */
export const keptDraft = (draft: ReflectDraft): string =>
  JSON.stringify({
    ...draft,
    cards: draft.cards.map(card => ({ ...toRow(card), saved: card.saved, hasSubtitle: card.hasSubtitle })),
  });

/** Null when there is none, or none that can be read. */
export function draftFrom(kept: string): ReflectDraft | null {
  if (!kept) return null;
  let draft: Readonly<Record<string, unknown>> = {};
  try {
    draft = fieldsOf(JSON.parse(kept));
  } catch {
    return null;
  }
  const cards = listOf(draft['cards']).map((row): DraftCard => {
    const { saved, hasSubtitle } = fieldsOf(row);
    const { id, kind } = fieldsOf(saved);
    return {
      ...questionOf(row),
      key: newCardKey(),
      hasSubtitle: hasSubtitle === true,
      saved: id ? { id: textOf(id), kind: textOf(kind) } : null,
    };
  });
  return {
    id: textOf(draft['id']),
    title: textOf(draft['title']),
    about: textOf(draft['about']),
    closes: textOf(draft['closes']),
    wasClosing: textOf(draft['wasClosing']),
    wasOn: draft['wasOn'] === true,
    hasAnswers: draft['hasAnswers'] === true,
    cards,
    open: '',
  };
}

/** Another kind makes a saved question a new one, so no old answer is read as the new kind's. */
export function changeKind(card: DraftCard, kind: OwnKind): DraftCard {
  const id = card.saved?.kind === kind ? card.saved.id : '';
  const blank = blankCard(kind);
  const lists = {
    choices: card.choices.length ? card.choices : blank.choices,
    statements: card.statements.length ? card.statements : blank.statements,
    columns: card.columns.length ? card.columns : blank.columns,
  };
  return { ...card, ...lists, id, kind, hasSubtitle: card.hasSubtitle || kind === 'section' };
}

export const copyCard = (card: DraftCard): DraftCard => ({ ...card, key: newCardKey(), id: '', saved: null });

/* Moving. */

type Cards = readonly DraftCard[];

/** A heading and the questions under it. Those before the first heading are a block too. `end` is past its last. */
interface Block {
  readonly start: number;
  readonly end: number;
}
function blocksOf(cards: Cards): readonly Block[] {
  const starts = cards.flatMap(({ kind }, at) => (kind === 'section' || at === 0 ? [at] : []));
  return starts.map((start, at) => ({ start, end: starts[at + 1] ?? cards.length }));
}
const blockAt = (cards: Cards, at: number): Block =>
  blocksOf(cards).find(({ start, end }) => at >= start && at < end) ?? { start: at, end: at + 1 };

function shift(cards: Cards, { start, end }: Block, before: number): Cards {
  if (before >= start && before <= end) return cards;
  const run = cards.slice(start, end);
  const rest = [...cards.slice(0, start), ...cards.slice(end)];
  const at = before > start ? before - run.length : before;
  return [...rest.slice(0, at), ...run, ...rest.slice(at)];
}

/** One step up or down: a question past one card, a heading with its questions past the block beside it. */
export function stepCard(cards: Cards, at: number, by: -1 | 1): Cards {
  if (cards[at]?.kind !== 'section') {
    const to = by < 0 ? at - 1 : at + 2;
    return to < 0 || to > cards.length ? cards : shift(cards, { start: at, end: at + 1 }, to);
  }
  const blocks = blocksOf(cards);
  const mine = blocks.findIndex(({ start }) => start === at);
  const [block, beside] = [blocks[mine], blocks[mine + by]];
  return block && beside ? shift(cards, block, by < 0 ? beside.start : beside.end) : cards;
}

/** Dropped before another card, or at the end with `cards.length`. A heading lands only where it splits no block. */
export function dropCard(cards: Cards, at: number, before: number): Cards {
  if (cards[at]?.kind !== 'section') return shift(cards, { start: at, end: at + 1 }, before);
  const isBetween = before === 0 || before === cards.length || cards[before]?.kind === 'section';
  return isBetween ? shift(cards, blockAt(cards, at), before) : cards;
}

/** A question to the foot of another heading's, by where that block starts. */
export const moveUnder = (cards: Cards, at: number, start: number): Cards =>
  shift(cards, { start: at, end: at + 1 }, blockAt(cards, start).end);

/** The other headings a question can go under. */
export const otherBlocks = (cards: Cards, at: number): readonly { readonly start: number; readonly name: string }[] =>
  blocksOf(cards)
    .filter(({ start }) => start !== blockAt(cards, at).start)
    .map(({ start }) => {
      const head = cards[start];
      const name =
        head?.kind === 'section' ? head.words.trim() || REFLECT_LABELS.untitledHeading : REFLECT_LABELS.noHeading;
      return { start, name };
    });

/** A heading fits here only when questions stay under the one before. */
export function canStartHeading(cards: Cards, at: number): boolean {
  const { start } = blockAt(cards, at);
  return cards[at]?.kind !== 'section' && at > (cards[start]?.kind === 'section' ? start + 1 : start);
}
export const hasQuestions = (cards: Cards, at: number): boolean => {
  const { start, end } = blockAt(cards, at);
  return end - start > 1;
};

/** What a question added here is: the kind of the one above it. */
export const kindAbove = (cards: Cards, at: number): OwnKind => {
  const above = cards
    .slice(0, at)
    .filter(({ kind }) => kind !== 'section')
    .at(-1);
  return OWN_KINDS.find(kind => kind === above?.kind) ?? 'choice';
};

/** A question's number among the questions. */
export const numberAt = (cards: Cards, at: number): number =>
  cards.slice(0, at + 1).filter(({ kind }) => kind !== 'section').length;

/** "question 3, “What helped?”" */
export function cardSaid(cards: Cards, at: number): string {
  const card = cards[at];
  const words = card?.words.trim();
  if (card?.kind === 'section') return words ? `the heading “${words}”` : 'a heading';
  return `question ${numberAt(cards, at)}${words ? `, “${words}”` : ''}`;
}
/** For a screen reader: "Moved to question 3, under How It Went." */
export function movedSaid(cards: Cards, key: string): string {
  const at = cards.findIndex(card => card.key === key);
  const card = cards[at];
  if (card?.kind === 'section') return `Moved the heading ${card.words.trim() || REFLECT_LABELS.untitledHeading}.`;
  const head = cards[blockAt(cards, at).start];
  const under = head?.kind === 'section' && head.words.trim();
  return `Moved to question ${numberAt(cards, at)}${under ? `, under ${under}` : ''}.`;
}

/** "Text · Long Answer" */
export function kindOf({ kind, isLong, levels, isMultiple, isDropDown }: ReflectQuestion): string {
  if (kind === 'text') return `Text · ${isLong ? 'Long Answer' : 'One Line'}`;
  if (kind === 'rating') return `Rating · ${levels} Levels`;
  if (kind === 'choice') return `Choice${isMultiple ? ' · Multiple Answers' : isDropDown ? ' · Drop-Down' : ''}`;
  return KIND_CHOICES.find(({ id }) => id === kind)?.name ?? 'Question';
}
