// Shapes for the comment bank's sentences, facts and drafts (shared/comment-bank/) as a report's questionnaire holds
// them. A bank object may carry more than is listed: the index signature lets those through. Types only: nothing here
// runs.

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
