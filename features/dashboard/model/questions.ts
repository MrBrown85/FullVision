// What students ask, as a line of the Inbox or in full, and the line under those shown.
import type { StudentQuestion } from '../../../data-api/asking.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { colourOf } from '../../../data-api/students.ts';

export interface AskedLine {
  readonly question: StudentQuestion;
  /** After the student's name: " asked on Light Lab: “Why is it red?”", with the class when it is another one. */
  readonly asked: string;
  /** "Light Lab · Science 8 · Nov 3" */
  readonly about: string;
  /** Of the student's picture. */
  readonly colour: string;
}

export function askedLine(question: StudentQuestion, classId: ClassId): AskedLine {
  const { title, className, day, words } = question;
  const elsewhere = question.classId === classId ? '' : ` · ${className}`;
  return {
    question,
    asked: ` asked on ${title}${elsewhere}: “${words}”`,
    about: [title, className, day].filter(Boolean).join(' · '),
    colour: colourOf(question.studentId),
  };
}

/** "+ 2 More Questions", or with none shown "3 Questions From Students →". '' when they are all shown. */
export function moreQuestions(count: number, shown: number): string {
  const [more, words] = [count - shown, (many: number) => (many === 1 ? 'Question' : 'Questions')];
  if (!shown) return count ? `${count} ${words(count)} From Students →` : '';
  return more > 0 ? `+ ${more} More ${words(more)}` : '';
}
