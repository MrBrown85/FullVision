// The Learner Profile in one answer. The student's note to the teacher comes only once Show is pressed.
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { SentLoads } from '../../../data-api/studentPage.ts';
import type { CoreSelfShown } from '../model/coreSelf.ts';
import { readCoreSelf } from '../model/coreSelf.ts';
import type { FeedbackShown, SaidFilter } from '../model/feedbackSaid.ts';
import { readFeedbackShown } from '../model/feedbackSaid.ts';
import type { GoalsShown } from '../model/goals.ts';
import { readGoalsShown } from '../model/goals.ts';
import type { Profile } from '../model/profile.ts';
import { readProfile } from '../model/profile.ts';
import type { SeesLearning } from '../model/seesLearning.ts';
import { readSeesLearning } from '../model/seesLearning.ts';

interface ProfileAsked {
  /** "Ana". */
  readonly shortName: string;
  /** The term of the Core Competencies. Null for today's. */
  readonly term: number | null;
  readonly filter: SaidFilter;
  readonly isNoteShown: boolean;
  readonly sent: SentLoads;
}

interface ProfileTab {
  readonly profile: Profile;
  readonly goals: GoalsShown;
  readonly sees: SeesLearning;
  readonly core: CoreSelfShown;
  /** Null while the class has it off. */
  readonly said: FeedbackShown | null;
}

export function readProfileTab(classId: ClassId, studentId: StudentId, asked: ProfileAsked): ProfileTab {
  const { shortName, term, filter, isNoteShown, sent } = asked;
  const answers = sent.answers === 'here' ? 'here' : '';
  return {
    profile: readProfile(classId, studentId, answers, isNoteShown ? 'uncovered' : ''),
    goals: readGoalsShown(classId, studentId),
    sees: readSeesLearning(classId, studentId, shortName),
    core: readCoreSelf(classId, studentId, term === null ? '' : String(term), answers),
    said: readFeedbackShown(classId, studentId, shortName, filter, sent.feedback === 'here' ? 'here' : ''),
  };
}
