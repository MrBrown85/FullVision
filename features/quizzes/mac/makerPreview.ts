// The quiz as a student sees it, for the Mac. No right answer is in it.
import type { ClassId, PictureId } from '../../../data-api/ids.ts';
import type { MadeQuestion, MadeQuiz } from '../../../data-api/quizMade.ts';
import { mixedItems } from '../../../data-api/quizMaking.ts';
import { sentenceParts, wordBank } from '../../../data-api/quizSentence.ts';
import { readLevelWording } from '../../../data-api/quizWording.ts';
import { LEVELS } from '../model/answers.ts';
import { LABELS } from '../model/labels.ts';
import { passageName } from '../model/making.ts';

interface PreviewLevel {
  readonly name: string;
  readonly words: string;
}

export interface PreviewQuestion {
  readonly key: string;
  readonly number: number;
  /** On the first question under a passage. '' for none. */
  readonly passageTitle: string;
  readonly passageText: string;
  readonly prompt: string;
  readonly picture: PictureId | null;
  readonly pictureWords: string;
  readonly hint: string;
  /** Choices, items mixed up, prompts to match, or a word bank. */
  readonly options: readonly string[];
  /** A sentence with a gap wherever a blank is. */
  readonly sentence: string;
  /** Where the answer is written. */
  readonly box: 'none' | 'line' | 'tall';
  readonly unit: string;
  /** What each level means, Emerging first. */
  readonly levels: readonly PreviewLevel[];
}

const GAP = '________';

function optionsOf({ kind, choices, key, matching, blanks }: MadeQuestion): readonly string[] {
  if (kind === 'choice') return choices.map(({ text }) => text);
  if (kind === 'true_false') return ['True', 'False'];
  if (kind === 'order') return mixedItems(key, choices).map(({ text }) => text);
  if (kind === 'match') return matching.pairs.map(({ prompt }) => prompt);
  return kind === 'blanks' && blanks.hasBank ? wordBank(blanks.sentence) : [];
}

function levelsOf({ kind, text, competencyId }: MadeQuestion, classId: ClassId): readonly PreviewLevel[] {
  if (kind !== 'text' || !text.isByLevel) return [];
  const descriptors = text.descriptors ?? readLevelWording(classId, competencyId).descriptors;
  return LEVELS.map(({ name }, at) => ({ name, words: descriptors[at] ?? '' }));
}

const boxOf = ({ kind, text }: MadeQuestion): PreviewQuestion['box'] => {
  if (kind === 'text') return text.isLong ? 'tall' : 'line';
  return kind === 'number' || kind === 'short' ? 'line' : 'none';
};

export const previewOf = ({ questions, passages }: MadeQuiz, classId: ClassId): readonly PreviewQuestion[] =>
  questions.map((question, at) => {
    const { key, kind, prompt, picture, isMultiple, number, blanks } = question;
    const passage = passages.find(({ id }) => id === question.passageId);
    const isFirst = passage && questions[at - 1]?.passageId !== passage.id;
    return {
      key,
      number: at + 1,
      passageTitle: isFirst ? passageName(passage.title) : '',
      passageText: isFirst ? passage.text : '',
      prompt,
      picture: picture?.id ?? null,
      pictureWords: picture?.description ?? '',
      hint: kind === 'choice' && isMultiple ? LABELS.pickAll : '',
      options: optionsOf(question),
      sentence:
        kind === 'blanks'
          ? sentenceParts(blanks.sentence)
              .map(({ words, blank }) => (blank === null ? words : GAP))
              .join('')
          : '',
      box: boxOf(question),
      unit: kind === 'number' && !number.needsUnit ? number.unit : '',
      levels: levelsOf(question, classId),
    };
  });
