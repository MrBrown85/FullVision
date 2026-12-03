// What teacher/comment-bank.js sets for other files to use, as the type check sees it.
// The Comment Bank's engine (teacher/comment-bank.js, not checked yet). Only
// the members a checked file uses are typed.
declare var CommentBank: {
  STANDING: Record<string, string>;
  SKILLS: Record<string, { key: string; name: string }[]>;
  HABITS: { key: string; name: string; desc: string }[];
  aOrAn(word: string): string;
  gradeOf(facts: unknown): { kind: string; letter?: string; standing?: string; next?: string; word?: string } | null;
  angle(facts: unknown, picks: unknown): { id: string };
  stepOf(sentence: unknown): string | null;
  // Called by the grader's Note for the Report (teacher/assign-grader-notes.js).
  bestPieceSentence(...args: any[]): any;
  bestPieceSkillOf(...args: any[]): any;
  studentRef(...args: any[]): any;
  facts(...args: any[]): any;
  [key: string]: any;
};
