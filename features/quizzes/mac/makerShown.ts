// All that the card of a quiz being made shows, in one answer for the Mac.
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { MadePassage, MadeQuestion } from '../../../data-api/quizMade.ts';
import type { QuizCompetency } from '../../../data-api/quizMaking.ts';
import { readQuizCompetencies } from '../../../data-api/quizMaking.ts';
import { LABELS } from '../model/labels.ts';
import { KINDS, MOST } from '../model/kinds.ts';
import type { Making } from '../model/making.ts';
import { canMove, canMovePassage, isFull, passageName, passageWords, rowOf } from '../model/making.ts';
import { madeHead, showingWords } from '../model/makingWords.ts';
import type { MadeOn } from '../model/problems.ts';
import { quizProblem } from '../model/problems.ts';
import { isListed } from '../model/settings.ts';
import type { OnForm } from './maker.ts';
import { madeOn, onForm } from './maker.ts';
import type { PassageEdit, QuestionEdit } from './makerEdit.ts';
import { passageEdit, questionEdit } from './makerEdit.ts';
import type { PreviewQuestion } from './makerPreview.ts';
import { previewOf } from './makerPreview.ts';
import type { MakerSide } from './makerSide.ts';
import { sideOf } from './makerSide.ts';

/** A question or a passage in the list. */
interface MakerRow {
  readonly key: string;
  readonly isPassage: boolean;
  /** Under a passage. */
  readonly isUnder: boolean;
  /** 0 for a passage. */
  readonly number: number;
  readonly words: string;
  readonly changed: string;
  readonly problem: string;
  /** Its competency, or a passage's "Questions 1 to 3". */
  readonly about: string;
  readonly worth: string;
  readonly canCopy: boolean;
  readonly canUp: boolean;
  readonly canDown: boolean;
}

export interface MakerChoice {
  readonly id: string;
  readonly name: string;
}

export interface MakerShown {
  readonly assessmentId: AssessmentId | null;
  /** Its questions are here. */
  readonly isHere: boolean;
  /** "3 Questions, 4 Points · 12 Answered" */
  readonly head: string;
  readonly said: string;
  readonly isStale: boolean;
  readonly mayTakeOff: boolean;
  /** What stops the whole quiz, once Save was tried. */
  readonly problem: string;
  /** "Showing Thinking", while the list is held to one competency. */
  readonly showing: string;
  readonly undo: string;
  readonly rows: readonly MakerRow[];
  readonly open: string;
  readonly question: QuestionEdit | null;
  readonly passage: PassageEdit | null;
  readonly kinds: readonly MakerChoice[];
  readonly canAdd: boolean;
  readonly canAddPassage: boolean;
  readonly side: MakerSide | null;
  /** Null while the questions are being made. */
  readonly preview: readonly PreviewQuestion[] | null;
}

const NOTHING: MakerShown = {
  assessmentId: null,
  isHere: false,
  head: '',
  said: LABELS.readingQuiz,
  isStale: false,
  mayTakeOff: false,
  problem: '',
  showing: '',
  undo: '',
  rows: [],
  open: '',
  question: null,
  passage: null,
  kinds: [],
  canAdd: false,
  canAddPassage: false,
  side: null,
  preview: null,
};

interface Of {
  readonly making: Making;
  readonly on: MadeOn;
  readonly competencies: readonly QuizCompetency[];
}

function questionRow({ making, on, competencies }: Of, question: MadeQuestion): MakerRow {
  const competency = competencies.find(({ id }) => id === question.competencyId)?.name ?? '';
  const row = rowOf(making, question, on, competency);
  return {
    key: row.key,
    isPassage: false,
    isUnder: making.quiz.passages.some(({ id }) => id === question.passageId),
    number: row.number,
    words: row.words,
    changed: row.changed,
    problem: row.problem,
    about: row.competency,
    worth: row.worth,
    canCopy: !isFull(making.quiz),
    canUp: canMove(making, row.key, -1),
    canDown: canMove(making, row.key, 1),
  };
}

function passageRow({ making }: Of, { id, title }: MadePassage): MakerRow {
  const { words, isProblem } = passageWords(making, id);
  return {
    key: id,
    isPassage: true,
    isUnder: false,
    number: 0,
    words: passageName(title),
    changed: '',
    problem: isProblem ? words : '',
    about: isProblem ? '' : words,
    worth: '',
    canCopy: false,
    canUp: canMovePassage(making, id, -1),
    canDown: canMovePassage(making, id, 1),
  };
}

/** The questions, a passage's under it. A passage with no question yet is at the end. */
function rowsOf(of: Of): readonly MakerRow[] {
  const { making, on } = of;
  const { questions, passages } = making.quiz;
  const isShown = (each: MadeQuestion) => each.key === making.open || isListed(each, making.only, on);
  const group = (passage: MadePassage) => {
    const under = questions.filter(({ passageId }) => passageId === passage.id).filter(isShown);
    const isAway = making.only !== null && !under.length && making.open !== passage.id;
    return isAway ? [] : [passageRow(of, passage), ...under.map(each => questionRow(of, each))];
  };
  const inOrder = questions.flatMap(question => {
    const passage = passages.find(({ id }) => id === question.passageId);
    if (!passage) return isShown(question) ? [questionRow(of, question)] : [];
    const first = questions.find(({ passageId }) => passageId === passage.id);
    return first?.key === question.key ? group(passage) : [];
  });
  const empty = passages.filter(({ id }) => !questions.some(({ passageId }) => passageId === id));
  return [...inOrder, ...empty.flatMap(group)];
}

function shownOf(form: OnForm, making: Making): MakerShown {
  const { held, note, assessmentId, isPreview } = form;
  const { opened } = held;
  const { quiz, only, undo, open } = making;
  const on = madeOn(form);
  const competencies = readQuizCompetencies(on.classId, on.competencyIds);
  const of = { making, on, competencies };
  const sent = opened?.sent ?? 0;
  const question = quiz.questions.find(({ key }) => key === open);
  const passage = quiz.passages.find(({ id }) => id === open);
  return {
    assessmentId,
    isHere: true,
    head: madeHead(quiz, sent),
    said: note || (opened?.said ?? ''),
    isStale: opened?.isStale ?? false,
    mayTakeOff: sent === 0 && !opened?.answered.length,
    problem: making.isTried ? quizProblem(quiz, on) : '',
    showing: only === null ? '' : showingWords(only, competencies),
    undo: undo?.words ?? '',
    rows: rowsOf(of),
    open: open ?? '',
    question: question ? questionEdit(making, question, on, competencies) : null,
    passage: passage ? passageEdit(making, passage, on) : null,
    kinds: KINDS.map(({ kind, name }) => ({ id: kind, name })),
    canAdd: !isFull(quiz),
    canAddPassage: quiz.passages.length < MOST.passages,
    side: sideOf(making, on, competencies, opened?.shownOn ?? ''),
    preview: isPreview ? previewOf(quiz, on.classId) : null,
  };
}

/** Null when the form has no quiz. */
export function readQuizMaker(): MakerShown | null {
  const form = onForm();
  if (!form) return null;
  const { opened, making } = form.held;
  return making ? shownOf(form, making) : opened ? null : { ...NOTHING, assessmentId: form.assessmentId };
}
