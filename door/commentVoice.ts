// What a student wrote of themselves in About Me and the Goal Check-In.
import { kept } from './changes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { entriesOf } from './voiceEntries.ts';
import { fieldsOf, textOf } from '../data-api/check.ts';
import { StudentVoice } from '../shared/student-voice.ts';

const ANSWERS = ['goal', 'good', 'hard', 'better', 'learns', 'private'] as const;

type AnswerKey = (typeof ANSWERS)[number];

export interface Answer {
  readonly key: AnswerKey;
  /** As it was written. */
  readonly text: string;
  /** How the goal stands, in the student's words. '' for every other answer. */
  readonly standing: string;
  readonly isPrivate: boolean;
}

const WHERE: Readonly<Record<AnswerKey, readonly ['about' | 'checkin', string]>> = {
  goal: ['checkin', 'coreGoal'],
  good: ['about', 'goodAt'],
  hard: ['about', 'hard'],
  better: ['about', 'goal'],
  learns: ['about', 'learns'],
  private: ['about', 'note'],
};

/** The newest of each, whichever report is open. */
function answersIn(entries: ReturnType<typeof StudentVoice.entries>): readonly Answer[] {
  const profile = fieldsOf(StudentVoice.profile(entries));
  const status = fieldsOf(fieldsOf(fieldsOf(profile['checkin'])['status'])['v']);
  return ANSWERS.flatMap(key => {
    const [from, name] = WHERE[key];
    const item = fieldsOf(fieldsOf(profile[from])[name]);
    const text = textOf(fieldsOf(item['v'])['text']).trim();
    const isPrivate = key === 'private' || fieldsOf(item['q'])['teacher_only'] === true;
    const standing = key === 'goal' ? textOf(status['text']) : '';
    return text ? [{ key, text, standing, isPrivate }] : [];
  });
}

/** The newest of each, whichever report is open. */
export const readAnswers = kept((classId: ClassId, studentId: StudentId): readonly Answer[] =>
  answersIn(entriesOf(classId, studentId)),
);

/** They come with the class. */
export const loadAnswers = async (_classId: ClassId): Promise<unknown> => undefined;
