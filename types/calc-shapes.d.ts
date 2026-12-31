// Shapes shared/calc.ts reads from the data layer, which does not type them
// (getAssessments, getScores and the rest return untyped lists). Each has the
// one field calc.js can rely on and lets the rest through, so a typo in a field
// name is not caught; the data layer's own typing is the place to tighten them.

/** A quiz question as list_quiz returns it (its key beside it when the teacher reads it). */
interface CalcQuizQuestion {
  id: string;
  kind: string;
  points?: number | string | null;
  body?: CalcQuizBody | null;
  for_everyone?: string | null;
  tag_id?: string | null;
  archived_at?: string | null;
  key?: CalcQuizKey;
  choices?: { id: string; text: string }[] | null;
}

/** A question's body: the four level descriptors, the blanks, the match items, the unit. */
interface CalcQuizBody {
  levels?: unknown[] | null;
  parts?: (string | { id: string })[];
  items?: { id: string; text: string }[];
  unit?: string;
  unit_hidden?: boolean;
  fractions?: boolean;
}

/** A right answer or a student's answer to one question: a choice's ids, a True or False, a number, a Short Answer's
 *  text (a key: its accepted texts), or a blank's or an item's by id (QzAnswer, as save_quiz takes it). */
type CalcQuizValue = QzAnswer;

/** A question's key: its right answer, accepted answers, tolerance and marking rules. */
interface CalcQuizKey {
  answer?: CalcQuizValue;
  accepted?: CalcQuizValue[];
  tolerance?: number | string | null;
  rules?: CalcQuizRules | null;
}

/** The marking switches on a key (Spelling, Unit Required, Others, Scoring). */
interface CalcQuizRules {
  ignore_spaces?: boolean;
  ignore_caps?: boolean;
  ignore_accents?: boolean;
  unit_required?: boolean;
  missing_unit?: string;
  others?: string;
  score?: string;
}

/** One answer's mark (_quizMarkAnswer): points earned and how it went. */
interface CalcQuizMark {
  earned: number;
  result: string;
  level?: number;
}

// A course's grade as getCourseLetterData gives it: the mean level, the % shown and its letter.
interface CourseLetter {
  Q: number | null;
  R: number | null;
  S: string | null;
}
