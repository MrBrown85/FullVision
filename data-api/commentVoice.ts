// What a student wrote of themselves in About Me and the Goal Check-In. An answer to the teacher only is marked private:
// it is shown here and never quoted.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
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
export function answersIn(entries: ReturnType<typeof StudentVoice.entries>): readonly Answer[] {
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

export const readAnswers = kept((classId: ClassId, studentId: StudentId): readonly Answer[] =>
  answersIn(StudentVoice.entries(classId, studentId)),
);

/** Asks for the class's answers, which don't come with it. */
export const loadAnswers = (classId: ClassId): Promise<unknown> => StudentVoice.load(classId, noteChoice);
