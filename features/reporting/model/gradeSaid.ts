// Whether a sentence gives the course a grade the gradebook doesn't show. It is asked only of a sentence from an earlier
// comment: the teacher's own are theirs. A piece's grade ("an A on the essay") and an initial are left alone.

const LETTER =
  /(?:^|[\s(])(?:[Aa]n?|earns?|earned|earning|has|had|have|got|gets|getting|of|is|at|with|receives?|received|receiving)\s+(?:an?\s+)?(A|B|C|F|IE)([+−-]?)(?=$|[\s,;:!?()]|\.(?!\s*[A-Z]))/g;
const OF_THE_COURSE =
  /\b(overall|this term|so far|grade|standing|average|mark|in the course|in this course|for the term|for the year)\b/i;
const OF_A_PIECE =
  /^\s*(?:\([^)]*\)\s*)?(?:on|in|for)\s+(?:the|her|his|their|a|an|this|that|my|each|every)\b(?!\s+(?:course|class|term|year)\b)/i;
/** Beside a letter, or with "overall" or "average". */
const PERCENT =
  /(?:[ABCF][+−-]?\s*\(\s*(\d{1,3}(?:\.\d+)?)\s?%\s*\))|(?:\b(?:overall|average)\b[^.%\d]{0,30}(\d{1,3}(?:\.\d+)?)\s?%)|(?:(\d{1,3}(?:\.\d+)?)\s?%\s+overall)/gi;

interface Shown {
  readonly mode: string;
  readonly letter: string | null;
  readonly pct: number | null;
  /** What the student is reported on. */
  readonly basis: string;
}

export function saysAnotherGrade(text: string, grade: Shown, course: string): boolean {
  if (grade.mode === 'proficiency' || grade.letter === null) return false;
  const isOfCourse = course !== '' && text.toLowerCase().includes(`in ${course.toLowerCase()}`);
  if (!isOfCourse && !OF_THE_COURSE.test(text)) return false;
  const isOnPiece = ({ 0: found, index }: RegExpExecArray) => OF_A_PIECE.test(text.slice(index + found.length));
  // Reported as IE, or on goals, the student has no letter to say.
  const shown = grade.basis === 'grade' ? grade.letter : grade.basis === 'ie' ? 'IE' : '';
  const letters = [...text.matchAll(LETTER)].filter(found => !isOnPiece(found));
  if (letters.some(([, letter = '', sign = '']) => letter + sign.replace('−', '-') !== shown)) return true;
  const { pct } = grade;
  if (pct === null) return false;
  return [...text.matchAll(PERCENT)]
    .filter(found => !isOnPiece(found))
    .some(([, beside, after, before]) => Math.abs(Number(beside ?? after ?? before) - pct) >= 0.5);
}
