// A quiz being made, put as the server takes it (save_quiz). Trimmed here as the server trims it.
import type { ClassId, CompetencyId } from './ids.ts';
import type {
  MadeBlanks,
  MadeChoice,
  MadeMatching,
  MadeNumber,
  MadeQuestion,
  MadeQuiz,
  MadeSpelling,
  QuizQuestionKind,
} from './quizMade.ts';
import { blankAnswers, blankWords, quizWords, sentenceParts, wordBank } from './quizSentence.ts';
import { readLevelWording } from './quizWording.ts';

/** Kinds that take an explanation, shown with the right answers on return. */
export const takesExplanation = (kind: QuizQuestionKind): boolean => ['choice', 'true_false', 'number'].includes(kind);

/** Assessed by level: worth no points. */
export const isMadeByLevel = ({ kind, text }: MadeQuestion): boolean => kind === 'text' && text.isByLevel;

/** What a question is worth, or null where it isn't a whole number. */
export function madePoints(question: MadeQuestion): number | null {
  if (isMadeByLevel(question)) return 0;
  const typed = question.points.trim();
  return /^\d+$/.test(typed) ? Number(typed) : null;
}

/** The accepted answers, each once. */
export const acceptedAnswers = (answers: readonly string[]): readonly string[] => [
  ...new Set(answers.map(quizWords).filter(Boolean)),
];

const spellingRules = ({ ignoresCapitals, ignoresSpaces, ignoresAccents }: MadeSpelling) => ({
  ignore_caps: ignoresCapitals,
  ignore_spaces: ignoresSpaces,
  ignore_accents: ignoresAccents,
});

const trimmed = (choices: readonly MadeChoice[]) => choices.map(({ id, text }) => ({ id, text: quizWords(text) }));

/** The matches: with Matches Can Repeat, pairs that read the same share one. Then the extra ones. */
export function matchesOf({ pairs, extras, canRepeat }: MadeMatching) {
  const matches: { id: string; text: string }[] = [];
  const answers: Record<string, string> = {};
  for (const { id, matchId, match } of pairs) {
    const text = quizWords(match);
    const shared = canRepeat ? matches.find(each => each.text === text) : undefined;
    if (!shared) matches.push({ id: matchId, text });
    answers[id] = shared?.id ?? matchId;
  }
  return { matches: [...matches, ...trimmed(extras)], answers };
}

function numberSaved({ answer, within, unit, takesFractions, needsUnit, missingUnit }: MadeNumber) {
  const [name, near] = [quizWords(unit), within.trim()];
  return {
    body: { ...(name && { unit: name }), ...(takesFractions && { fractions: true }) },
    key: {
      answer: Number(answer.trim()),
      tolerance: near ? Number(near) : null,
      ...(name && { rules: { unit_required: needsUnit, missing_unit: missingUnit } }),
    },
  };
}

function blanksSaved({ sentence, blanks, spelling, hasBank }: MadeBlanks) {
  const idAt = (at: number) => blanks[at]?.id ?? '';
  const answers: Record<string, string[]> = {};
  for (const [at, word] of blankWords(sentence).entries()) {
    answers[idAt(at)] = [...blankAnswers(word, blanks[at]?.also ?? '')];
  }
  return {
    body: {
      parts: sentenceParts(sentence).map(({ words, blank }) => (blank === null ? words : { id: idAt(blank) })),
      ...(hasBank && { bank: [...wordBank(sentence)] }),
    },
    key: { answer: answers, rules: spellingRules(spelling) },
  };
}

function matchingSaved(matching: MadeMatching) {
  const { matches, answers } = matchesOf(matching);
  return {
    choices: matches,
    body: {
      items: matching.pairs.map(({ id, prompt }) => ({ id, text: quizWords(prompt) })),
      reuse: matching.canRepeat,
    },
    key: { answer: answers, rules: { score: matching.isEach ? 'each' : 'all' } },
  };
}

function textSaved(classId: ClassId, { text, competencyId }: MadeQuestion) {
  const descriptors = text.descriptors ?? readLevelWording(classId, competencyId).descriptors;
  return {
    body: { ...(!text.isLong && { long: false }), ...(text.isByLevel && { levels: descriptors.map(quizWords) }) },
    key: { answer: null },
  };
}

/** What each kind saves of its own. */
function kindSaved(classId: ClassId, question: MadeQuestion) {
  const { kind, choices, right, short, isPartial } = question;
  const items = trimmed(choices);
  switch (kind) {
    case 'choice': {
      const known = right.filter(id => choices.some(choice => choice.id === id));
      return { choices: items, key: { answer: [...known].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)) } };
    }
    case 'true_false':
      return { key: { answer: question.isTrue } };
    case 'number':
      return numberSaved(question.number);
    case 'short': {
      const rules = { ...spellingRules(short.spelling), others: short.others };
      return { key: { answer: [...acceptedAnswers(short.answers)], rules } };
    }
    case 'blanks':
      return blanksSaved(question.blanks);
    case 'match':
      return matchingSaved(question.matching);
    case 'order':
      return {
        choices: items,
        key: { answer: items.map(({ id }) => id), rules: { score: isPartial ? 'steps' : 'all' } },
      };
    case 'text':
      return textSaved(classId, question);
  }
}

/** One question as the server keeps it. A competency no longer on the assessment counts toward none. */
export function questionSaved(classId: ClassId, question: MadeQuestion, competencies: readonly CompetencyId[]) {
  const { id, kind, prompt, isMultiple, competencyId, explanation, picture, passageId } = question;
  const own: ReturnType<typeof kindSaved> & { readonly body?: object } = kindSaved(classId, question);
  const body = { ...own.body, ...(picture && { picture: picture.id }) };
  return {
    ...(id && { id }),
    kind,
    prompt: quizWords(prompt),
    multiple: kind === 'choice' && isMultiple,
    points: madePoints(question) ?? 0,
    tag_id: competencyId && competencies.includes(competencyId) ? competencyId : null,
    ...('choices' in own && { choices: own.choices }),
    ...(Object.keys(body).length > 0 && { body }),
    key: { tolerance: null, why: takesExplanation(kind) ? quizWords(explanation) || null : null, ...own.key },
    ...(passageId && { passage_id: passageId }),
  };
}

/** `savedAt`: when the quiz this one was made from was saved, so an older one never goes over a newer. */
export function quizSaved(
  classId: ClassId,
  { settings, questions, passages }: MadeQuiz,
  competencies: readonly CompetencyId[],
  savedAt: string | null,
) {
  const { afterDue, openUntil, corrections } = settings;
  return {
    updated_at: savedAt,
    shuffle_questions: settings.shufflesQuestions,
    shuffle_choices: settings.shufflesChoices,
    tries: settings.tries,
    counts: settings.counts,
    shows: settings.shows,
    add_total: settings.showsTotal,
    after_due: afterDue,
    accept_until: afterDue === 'until' ? openUntil || null : null,
    corrections: corrections === 'nothing' ? 'none' : corrections,
    questions: questions.map(question => questionSaved(classId, question, competencies)),
    ...(passages.length > 0 && {
      passages: passages.map(({ id, title, text }) => ({ id, title: quizWords(title), text: quizWords(text) })),
    }),
  };
}
