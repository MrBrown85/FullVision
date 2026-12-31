// Shapes for teacher/report-questionnaire.ts, the Term Questionnaire's review screen, written so the
// file passes `tsc --strict`. Each lists the fields that file reads or writes, taken from where the
// objects are built: shared/comment-bank-engine.ts (facts, draft, draftMeta, staleness, context) and this file's
// own rows, claims and own-sentence box. The data getters (getStudents, getStudentTermRating) are untyped,
// so their results are cast at the call site to FvStudent and these. A bank object may carry more than
// is listed (the index signature lets those through). No running code reads this.

/** A bank sentence (COMMENT_BANK.sentences) or one the teacher wrote (My Bank, a course set). */
interface QnSentence extends CbSentence {
  claims?: string[];
  mine?: boolean;
  needs?: string[];
  habit?: string;
  level?: number;
  when?: Record<string, string | number | boolean>;
  setCase?: string;
  setComp?: string;
  general?: boolean;
  subjects?: string[];
  standing?: string;
  story?: string;
  skill?: string;
}

/** The bank's reading of the facts for one student (CommentBank.context). */
interface QnCtx extends CbCtx {
  habitsExcellent?: string;
  habitsGood?: string;
  habitToBuild?: string;
  habitsToBuild?: string;
}
