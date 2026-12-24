// The reflection builder for the Mac: what each card can do, and each press on one as an act that answers with the draft
// after it. What is typed the Mac puts in the draft itself.
import type { ClassId } from '../../../data-api/ids.ts';
import { readDraft, readReflections, saveOwn } from '../../../data-api/reflections.ts';
import type { OwnKind, ReflectQuestion } from '../../../data-api/reflectQuestions.ts';
import { todayFor } from '../../../data-api/termDates.ts';
import type { ReflectDraft, DraftCard } from '../model/builder.ts';
import {
  blankCard,
  canStartHeading,
  cardSaid,
  changeKind,
  copyCard,
  draftFrom,
  draftProblems,
  dropCard,
  hasQuestions,
  isDraftChanged,
  kindAbove,
  KIND_CHOICES,
  kindOf,
  MOST,
  movedSaid,
  moveUnder,
  numberAt,
  otherBlocks,
  startDraft,
  stepCard,
  toOwn,
  toQuestion,
} from '../model/builder.ts';
import type { SettingsQuestion } from '../model/moves.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';

interface HeadingChoice {
  readonly start: number;
  readonly name: string;
}
interface BuilderLine {
  readonly key: string;
  readonly number: number;
  /** "Text · Long Answer" */
  readonly kind: string;
  /** Why it can't be saved. */
  readonly problem: string;
  readonly canGoUp: boolean;
  readonly canGoDown: boolean;
  readonly canStartHeading: boolean;
  /** A heading with questions under it. */
  readonly hasQuestions: boolean;
  readonly headings: readonly HeadingChoice[];
}
interface KindChoice {
  readonly id: OwnKind;
  readonly name: string;
}
/** The most letters or lines each takes. */
interface BuilderMost {
  readonly title: number;
  readonly about: number;
  readonly words: number;
  readonly subtitle: number;
  readonly choice: number;
  readonly end: number;
  readonly choices: number;
  readonly items: number;
  readonly statements: number;
  readonly statement: number;
  readonly columns: number;
  readonly column: number;
}
interface BuilderNow {
  readonly most: BuilderMost;
  readonly kinds: readonly KindChoice[];
  readonly lines: readonly BuilderLine[];
  readonly canSave: boolean;
  readonly title: string;
  readonly closes: string;
  readonly questions: string;
  readonly isChanged: boolean;
}

/** `isTried`: Save has been pressed, so what is wrong is said. */
export function readBuilder(classId: ClassId, draft: ReflectDraft, start: ReflectDraft, isTried: boolean): BuilderNow {
  const { cards } = draft;
  const problems = draftProblems(draft, todayFor(classId));
  const said = isTried ? problems : null;
  return {
    most: MOST,
    kinds: KIND_CHOICES,
    lines: cards.map((card, at) => ({
      key: card.key,
      number: numberAt(cards, at),
      kind: kindOf(card),
      problem: said?.cards.get(card.key) ?? '',
      canGoUp: stepCard(cards, at, -1) !== cards,
      canGoDown: stepCard(cards, at, 1) !== cards,
      canStartHeading: canStartHeading(cards, at),
      hasQuestions: hasQuestions(cards, at),
      headings: card.kind === 'section' ? [] : otherBlocks(cards, at),
    })),
    canSave: problems === null,
    title: said?.title ?? '',
    closes: said?.closes ?? '',
    questions: said?.questions ?? '',
    isChanged: isDraftChanged(draft, start),
  };
}

/** A new reflection, or one of the class's own to change. */
export const openBuilder = (classId: ClassId, id: string): ReflectDraft =>
  startDraft(readReflections(classId)?.find(each => each.id === id) ?? null);
/** One half built, where the teacher left it. */
export const halfBuilt = (classId: ClassId): ReflectDraft | null => draftFrom(readDraft(classId));

export type BuilderPress = 'add' | 'kind' | 'copy' | 'remove' | 'up' | 'down' | 'drop' | 'under';
/** `to` is the card it is dropped before, or the heading it goes under. A null kind is the one above it. */
export interface BuilderAct {
  readonly press: BuilderPress;
  readonly at: number;
  readonly to: number;
  readonly kind: OwnKind | null;
}
interface BuilderDone {
  readonly draft: ReflectDraft;
  /** "Removed question 3", for Undo. '' for one that is no step. */
  readonly label: string;
  /** For VoiceOver. */
  readonly heard: string;
}

export function pressBuilder(draft: ReflectDraft, act: BuilderAct): BuilderDone {
  const { cards } = draft;
  const { press, at, to } = act;
  const card = cards[at];
  const answer = (next: readonly DraftCard[], open: string, label: string, heard = ''): BuilderDone => ({
    draft: { ...draft, cards: next, open },
    label,
    heard,
  });
  if (press === 'add') {
    const kind = act.kind ?? kindAbove(cards, at);
    const added = blankCard(kind);
    const label = kind === 'section' ? 'Added a heading' : 'Added a question';
    return answer([...cards.slice(0, at), added, ...cards.slice(at)], added.key, label);
  }
  if (!card) return answer(cards, draft.open, '');
  if (press === 'kind') {
    const changed = act.kind ? changeKind(card, act.kind) : card;
    return answer(
      cards.map(each => (each === card ? changed : each)),
      draft.open,
      '',
    );
  }
  const said = cardSaid(cards, at);
  if (press === 'copy') {
    const copy = copyCard(card);
    return answer([...cards.slice(0, at + 1), copy, ...cards.slice(at + 1)], copy.key, `Copied ${said}`);
  }
  if (press === 'remove')
    return answer(
      cards.filter(each => each !== card),
      '',
      `Removed ${said}`,
    );
  const moved =
    press === 'under'
      ? moveUnder(cards, at, to)
      : press === 'drop'
        ? dropCard(cards, at, to)
        : stepCard(cards, at, press === 'up' ? -1 : 1);
  return moved === cards
    ? answer(cards, draft.open, '')
    : answer(moved, draft.open, `Moved ${said}`, movedSaid(moved, card.key));
}

/** The questions as students would have them. */
export const previewedQuestions = (draft: ReflectDraft): readonly ReflectQuestion[] => draft.cards.map(toQuestion);

/** False when it couldn't be saved. */
export const saveReflection = (classId: ClassId, draft: ReflectDraft, isOn: boolean): Promise<boolean> =>
  saveOwn(classId, toOwn(draft, isOn));

export const askDiscardReflection = (): SettingsQuestion => ({
  title: REFLECT_LABELS.discardTitle,
  words: [REFLECT_LABELS.discardWords],
  yes: REFLECT_LABELS.discard,
});
