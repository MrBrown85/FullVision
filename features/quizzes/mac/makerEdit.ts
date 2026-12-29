// The open question or passage, with what its kind has to fill in, for the Mac.
import type { PictureId, QuestionId } from '../../../data-api/ids.ts';
import type { MadePassage, MadeQuestion, MadeSpelling, QuizQuestionKind } from '../../../data-api/quizMade.ts';
import { isMadeByLevel, madePoints, matchesOf, takesExplanation } from '../../../data-api/quizMadeSave.ts';
import type { QuizCompetency } from '../../../data-api/quizMaking.ts';
import { takesByLevel } from '../../../data-api/quizMaking.ts';
import { fractionsOf } from '../../../data-api/quizTyped.ts';
import { blankWords } from '../../../data-api/quizSentence.ts';
import { LONGEST_DESCRIPTOR, readLevelWording } from '../../../data-api/quizWording.ts';
import { LEVELS } from '../model/answers.ts';
import { acceptsText, perBlankText, perPairText, spellingText } from '../model/kindWords.ts';
import { FEWEST, kindName, MOST } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import type { Making } from '../model/making.ts';
import { canMovePassage, isFull, rowOf } from '../model/making.ts';
import type { MadeField, MadeOn } from '../model/problems.ts';
import { answeredAs, passageProblems, problemsOf } from '../model/problems.ts';
import type { MakerChoice } from './makerShown.ts';

interface EditProblem {
  readonly field: MadeField;
  readonly words: string;
}

/** A box with its words: a choice, an item, an answer, an extra match or a descriptor. */
interface EditLine {
  readonly id: string;
  readonly text: string;
  readonly isRight: boolean;
}

interface EditPair {
  readonly id: string;
  readonly prompt: string;
  readonly match: string;
}

interface EditBlank {
  readonly id: string;
  readonly word: string;
  readonly also: string;
}

interface EditSpelling {
  readonly words: string;
  readonly capitals: boolean;
  readonly spaces: boolean;
  readonly accents: boolean;
}

interface EditNumber {
  readonly answer: string;
  readonly within: string;
  readonly unit: string;
  readonly accepts: string;
  /** Each switch shows once it applies. */
  readonly showsFractions: boolean;
  readonly fractions: boolean;
  readonly showsUnit: boolean;
  readonly needsUnit: boolean;
  readonly missingUnit: string;
}

interface EditPicture {
  readonly id: PictureId;
  readonly description: string;
  readonly isNeeded: boolean;
}

/** The most each box holds, and whether one more can be added or taken away. */
interface EditMost {
  readonly prompt: number;
  readonly explanation: number;
  readonly choice: number;
  readonly answer: number;
  readonly also: number;
  readonly unit: number;
  readonly sentence: number;
  readonly descriptor: number;
  readonly description: number;
}

export interface QuestionEdit {
  readonly key: string;
  readonly id: QuestionId | null;
  readonly number: number;
  readonly kind: QuizQuestionKind;
  readonly kindName: string;
  /** A student has answered it: its kind and choices can't change. */
  readonly isLocked: boolean;
  readonly prompt: string;
  readonly takesExplanation: boolean;
  readonly explanation: string;
  readonly points: string;
  readonly isLeastPoints: boolean;
  readonly isByLevel: boolean;
  readonly mayBeByLevel: boolean;
  readonly competency: string;
  readonly competencies: readonly MakerChoice[];
  readonly picture: EditPicture | null;
  readonly problems: readonly EditProblem[];
  /** A Choice's choices, or an Ordering's items in order. */
  readonly choices: readonly EditLine[];
  readonly canAddChoice: boolean;
  readonly canRemoveChoice: boolean;
  readonly isMultiple: boolean;
  /** yes, no, or '' for not picked. */
  readonly isTrue: string;
  readonly numeric: EditNumber;
  readonly answers: readonly EditLine[];
  readonly canAddAnswer: boolean;
  readonly others: string;
  readonly spelling: EditSpelling;
  readonly sentence: string;
  readonly blanks: readonly EditBlank[];
  readonly hasBank: boolean;
  /** "0.67 Points per Blank", or per Pair. */
  readonly share: string;
  readonly pairs: readonly EditPair[];
  readonly canAddPair: boolean;
  readonly canRemovePair: boolean;
  readonly extras: readonly EditLine[];
  readonly canAddExtra: boolean;
  readonly canRepeat: boolean;
  readonly isEach: boolean;
  readonly isPartial: boolean;
  readonly isLong: boolean;
  /** One for each level, Emerging first. None unless it is assessed by level. */
  readonly descriptors: readonly EditLine[];
  /** The competency's own wording hasn't been read. */
  readonly wantsWording: boolean;
  readonly most: EditMost;
}

const MOST_IN: EditMost = {
  prompt: MOST.prompt,
  explanation: MOST.explanation,
  choice: MOST.choice,
  answer: MOST.answer,
  also: MOST.also,
  unit: MOST.unit,
  sentence: MOST.sentence,
  descriptor: LONGEST_DESCRIPTOR,
  description: MOST.description,
};

const spellingOf = (spelling: MadeSpelling): EditSpelling => ({
  words: spellingText(spelling),
  capitals: spelling.ignoresCapitals,
  spaces: spelling.ignoresSpaces,
  accents: spelling.ignoresAccents,
});

function numberOf({ number }: MadeQuestion): EditNumber {
  const hasUnit = number.unit.trim() !== '';
  return {
    answer: number.answer,
    within: number.within,
    unit: number.unit,
    accepts: acceptsText(number),
    showsFractions: number.takesFractions || fractionsOf(number).length > 0,
    fractions: number.takesFractions,
    showsUnit: hasUnit,
    needsUnit: hasUnit && number.needsUnit,
    missingUnit: number.missingUnit,
  };
}

function choicesOf({ choices, right, isMultiple }: MadeQuestion, isLocked: boolean) {
  return {
    choices: choices.map(({ id, text }) => ({ id, text, isRight: right.includes(id) })),
    canAddChoice: !isLocked && choices.length < MOST.choices,
    canRemoveChoice: !isLocked && choices.length > FEWEST,
    isMultiple,
  };
}

function wordsOf({ kind, short, blanks }: MadeQuestion) {
  const words = blankWords(blanks.sentence);
  return {
    answers: short.answers.map((text, at) => ({ id: String(at), text, isRight: true })),
    canAddAnswer: short.answers.length < MOST.answers,
    others: short.others,
    spelling: spellingOf(kind === 'blanks' ? blanks.spelling : short.spelling),
    sentence: blanks.sentence,
    blanks: words.length ? blanks.blanks.map(({ id, also }, at) => ({ id, also, word: words[at] || 'Empty' })) : [],
    hasBank: blanks.hasBank,
  };
}

function matchingOf(question: MadeQuestion) {
  const { kind, matching } = question;
  const { pairs, extras, canRepeat, isEach } = matching;
  return {
    share: kind === 'blanks' ? perBlankText(question) : kind === 'match' ? perPairText(question) : '',
    pairs: pairs.map(({ id, prompt, match }) => ({ id, prompt, match })),
    canAddPair: pairs.length < MOST.pairs,
    canRemovePair: pairs.length > FEWEST,
    extras: extras.map(({ id, text }) => ({ id, text, isRight: false })),
    canAddExtra: matchesOf(matching).matches.length < MOST.choices,
    canRepeat,
    isEach,
  };
}

/** What each level means: the competency's own wording, until the teacher types in one. */
function levelsOf(question: MadeQuestion, on: MadeOn) {
  const { text, competencyId, kind } = question;
  const isShown = kind === 'text' && text.isByLevel;
  const wording = isShown ? readLevelWording(on.classId, competencyId) : null;
  const own = text.descriptors ?? wording?.descriptors ?? [];
  return {
    descriptors: isShown ? LEVELS.map(({ name }, at) => ({ id: name, text: own[at] ?? '', isRight: false })) : [],
    wantsWording: isShown && !text.descriptors && wording?.isReady === false,
  };
}

function aboutOf(question: MadeQuestion, on: MadeOn, competencies: readonly QuizCompetency[]) {
  const { picture, kind, points, competencyId } = question;
  const isByLevel = isMadeByLevel(question);
  return {
    takesExplanation: takesExplanation(kind),
    points,
    isLeastPoints: (madePoints(question) ?? 0) <= 0,
    isByLevel,
    mayBeByLevel: kind === 'text' && (isByLevel || takesByLevel(on.classId, on.scoring === 'competencies')),
    competency: competencies.find(({ id }) => id === competencyId)?.id ?? '',
    competencies: [
      ...competencies.map(({ id, name }) => ({ id: String(id), name })),
      { id: '', name: LABELS.noCompetency },
    ],
    picture: picture && {
      id: picture.id,
      description: picture.description ?? '',
      isNeeded: picture.description !== null && !picture.description.trim(),
    },
  };
}

export function questionEdit(
  making: Making,
  question: MadeQuestion,
  on: MadeOn,
  competencies: readonly QuizCompetency[],
): QuestionEdit {
  const { key, id, kind, prompt, explanation, isTrue, isPartial, text } = question;
  const isLocked = answeredAs(on, id) !== null;
  const shows = making.isTried || making.left.includes(key);
  return {
    key,
    id,
    number: rowOf(making, question, on, '').number,
    kind,
    kindName: kindName(kind),
    isLocked,
    prompt,
    explanation,
    problems: shows ? problemsOf(question, on).map(({ field, words }) => ({ field, words })) : [],
    isTrue: isTrue === null ? '' : isTrue ? 'yes' : 'no',
    numeric: numberOf(question),
    isPartial,
    isLong: text.isLong,
    most: MOST_IN,
    ...aboutOf(question, on, competencies),
    ...choicesOf(question, isLocked),
    ...wordsOf(question),
    ...matchingOf(question),
    ...levelsOf(question, on),
  };
}

interface EditUnder {
  readonly key: string;
  readonly number: number;
  readonly words: string;
  readonly kind: string;
  readonly worth: string;
}

export interface PassageEdit {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly titleProblem: string;
  readonly textProblem: string;
  readonly underProblem: string;
  readonly under: readonly EditUnder[];
  readonly canAdd: boolean;
  readonly canUp: boolean;
  readonly canDown: boolean;
  readonly mostTitle: number;
  readonly mostText: number;
}

export function passageEdit(making: Making, { id, title, text }: MadePassage, on: MadeOn): PassageEdit {
  const shows = making.isTried || making.left.includes(id);
  const problems = shows ? passageProblems(making.quiz, id) : { title: '', text: '', questions: '' };
  return {
    id,
    title,
    text,
    titleProblem: problems.title,
    textProblem: problems.text,
    underProblem: problems.questions,
    under: making.quiz.questions
      .filter(({ passageId }) => passageId === id)
      .map(question => {
        const { key, number, words, kind, worth } = rowOf(making, question, on, '');
        return { key, number, words, kind, worth };
      }),
    canAdd: !isFull(making.quiz),
    canUp: canMovePassage(making, id, -1),
    canDown: canMovePassage(making, id, 1),
    mostTitle: MOST.passageTitle,
    mostText: MOST.passageText,
  };
}
