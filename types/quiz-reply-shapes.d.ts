/** A quiz and its questions with their keys, as Preview as a Student draws one (shared/preview-source.ts). */

/** A question's body, by kind: the blanks' sentence and Word Bank, a matching's items, a number's unit, a text's
   levels, and a picture any kind may have. */
type QuizBody = {
  parts?: (string | { id: string })[];
  bank?: string[];
  items?: { id: string; text: string }[];
  reuse?: boolean;
  unit?: string;
  fractions?: boolean;
  long?: boolean;
  levels?: string[];
  picture?: string;
};

type QuizKey = {
  answer: QzAnswer;
  tolerance: number | null;
  why: string | null;
  accepted?: QzAnswer[];
  rules?: CalcQuizRules | null;
};

type QuizQuestion = {
  id: string;
  position: number | null;
  kind: string;
  prompt: string;
  choices: { id: string; text: string }[] | null;
  multiple: boolean;
  points: number;
  tag_id: string | null;
  answered: boolean;
  archived_at: string | null;
  key: QuizKey;
  body?: QuizBody | null;
  passage_id?: string | null;
  for_everyone?: string | null;
};

/** A quiz's settings, as they are saved. */
type QuizSettings = {
  assessment_id?: string;
  updated_at: string | null;
  shuffle_questions: boolean;
  shuffle_choices: boolean;
  tries: number;
  counts: string;
  shows: string;
  add_total: boolean;
  after_due: string;
  accept_until: string | null;
  corrections?: string | null;
  /** When fixing ended (an ISO time), or null while students may still send fixes. */
  fixes_closed_at?: string | null;
};

type QuizReply = {
  quiz: QuizSettings | null;
  questions: QuizQuestion[];
  archived: QuizQuestion[];
  passages?: { id: string; title: string; text: string }[];
};
