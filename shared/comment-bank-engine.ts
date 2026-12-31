/* The Comment Bank's engine. The teacher writes the comment; the bank (shared/comment-bank.js) offers wording in BC's
   four parts, each sentence filled in for the student and offered only when every slot it names has a value and its
   `when` matches.

   This file is what the rest of the app calls. The work is in shared/comment-bank/:
   - facts.ts reads what FullVision has for one student this term. It never reads the page or the observations (Colin,
     Oct 30: Generate never quotes an observation). Everything after it is pure.
   - context.ts turns the facts and the teacher's picks into slot values, from skills.ts, strengths.ts, top-skills.ts,
     pieces.ts, habits-part.ts, grade.ts and report-path.ts.
   - fits.ts and fill.ts decide what the Comment Bank column shows.
   - draft.ts is Generate Comment: story.ts, step-order.ts, choose.ts and compose.ts, a step each.
   - verify.ts checks a draft's claims (claims.ts) against the facts.
   - approved-comment.ts and changed-since.ts keep what an approved comment was built from, and say what has changed. */
import { approvedIds, draftMeta, factsHash } from './comment-bank/approved-comment.ts';
import { bestPieceSentence } from './comment-bank/best-piece-sentence.ts';
import { staleness } from './comment-bank/changed-since.ts';
import { requiredParts, stepPool } from './comment-bank/choose.ts';
import { languageGoalChoice, languageGoalsChecklist, supportChecklist } from './comment-bank/class-lines.ts';
import { classUsage } from './comment-bank/class-usage.ts';
import { context } from './comment-bank/context.ts';
import { deadlineRange, deadlineText } from './comment-bank/deadline.ts';
import { draft, redrawHabits } from './comment-bank/draft.ts';
import { facts, studentRef } from './comment-bank/facts.ts';
import { fill, realise, sentenceTokens } from './comment-bank/fill.ts';
import { fits } from './comment-bank/fits.ts';
import { STANDING, closeTo, gradeOf } from './comment-bank/grade.ts';
import { HC } from './comment-bank/habits-part.ts';
import { HABITS, SCALE } from './comment-bank/habits.ts';
import { nearIdentical } from './comment-bank/near-identical.ts';
import { notHandedInSentence } from './comment-bank/not-handed-in.ts';
import { workMark } from './comment-bank/overall-words.ts';
import { bestOrderOf, bestPieceSkillOf } from './comment-bank/pieces.ts';
import { usedBy, valuesIn } from './comment-bank/read-back.ts';
import { goalsOffered, ieOffered, ieProblemOf, ieSource, reportPath } from './comment-bank/report-path.ts';
import { sharedNextStep } from './comment-bank/shared-next-step.ts';
import { SKILLS } from './comment-bank/skill-table.ts';
import { bankEntry, skillFor } from './comment-bank/skills.ts';
import { DRAFT_STEPS, provenance, seedFor, stepOf } from './comment-bank/steps.ts';
import { angle } from './comment-bank/story.ts';
import { nextSkillOf, nextStepOf, strongestOf } from './comment-bank/strengths.ts';
import { fitName, supportChoice, supportFit } from './comment-bank/support-choice.ts';
import { provenanceAs } from './comment-bank/verify.ts';
import { aOrAn, list, numberWords } from './comment-bank/words.ts';

export const CommentBank = {
  SCALE: SCALE,
  HABITS: HABITS,
  habitChoice: HC,
  facts: facts,
  context: context,
  fits: fits,
  fill: fill,
  usedBy: usedBy,
  valuesIn: valuesIn,
  provenanceAs: provenanceAs,
  draft: draft,
  redrawHabits: redrawHabits,
  classUsage: classUsage,
  nearIdentical: nearIdentical,
  stepPool: stepPool,
  provenance: provenance,
  factsHash: factsHash,
  draftMeta: draftMeta,
  approvedIds: approvedIds,
  staleness: staleness,
  STANDING: STANDING,
  aOrAn: aOrAn,
  closeTo: closeTo,
  workMark: workMark,
  gradeOf: gradeOf,
  ieOffered: ieOffered,
  goalsOffered: goalsOffered,
  reportPath: reportPath,
  ieSource: ieSource,
  ieProblemOf: ieProblemOf,
  deadlineText: deadlineText,
  deadlineRange: deadlineRange,
  numberWords: numberWords,
  notHandedInSentence: notHandedInSentence,
  requiredParts: requiredParts,
  seedFor: seedFor,
  realise: realise,
  sentenceTokens: sentenceTokens,
  bestPieceSentence: bestPieceSentence,
  studentRef: studentRef,
  DRAFT_STEPS: DRAFT_STEPS,
  angle: angle,
  strongestOf: strongestOf,
  bestOrderOf: bestOrderOf,
  skillFor: skillFor,
  bestPieceSkillOf: bestPieceSkillOf,
  nextStepOf: nextStepOf,
  sharedNextStep: sharedNextStep,
  bankEntry: bankEntry,
  nextSkillOf: nextSkillOf,
  SKILLS: SKILLS,
  languageGoalsChecklist: languageGoalsChecklist,
  languageGoalChoice: languageGoalChoice,
  supportChecklist: supportChecklist,
  supportChoice: supportChoice,
  supportFit: supportFit,
  fitName: fitName,
  stepOf: stepOf,
  list: list,
};

globalThis.CommentBank = CommentBank; // bridge until the classic files that read it import it
