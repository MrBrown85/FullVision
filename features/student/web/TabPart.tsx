import { readHandIns } from '../../../data-api/studentHandIns.ts';
import type { StudentFigures } from '../../../data-api/studentPage.ts';
import { useCalm } from '../../../data-api/useCalm.ts';
import type { StudentTabId } from '../model/tabs.ts';
import { Competencies } from './Competencies.tsx';
import { Grades } from './Grades.tsx';
import { Notes } from './Notes.tsx';
import { Overview } from './Overview.tsx';
import { Profile } from './Profile.tsx';
import { useCompetencyView } from './useCompetencyView.ts';
import { useGradesView } from './useGradesView.ts';
import { useNotesView } from './useNotesView.ts';
import { useOverviewView } from './useOverviewView.ts';
import { useProfileView } from './useProfileView.ts';
import { useWays } from './ways.ts';
import { useWorkView } from './useWorkView.ts';
import { useFirstPictures, Work } from './Work.tsx';

/** What the open tab holds. How the teacher has each tab is kept here, so another tab and back changes nothing. Key
 * it by the student: the next one starts with every row closed and every private word hidden again. */
export function TabPart(props: {
  readonly tab: StudentTabId;
  /** Whether what the student sent has come. */
  readonly sent: StudentFigures['sent'];
  /** The observation the link names, '' for none. */
  readonly observation: string;
}) {
  const { classId, studentId } = useWays();
  const overview = useOverviewView();
  const competencies = useCompetencyView();
  const grades = useGradesView();
  const work = useWorkView();
  const notes = useNotesView();
  const profile = useProfileView();
  useFirstPictures(useCalm(() => readHandIns(classId, studentId)));
  switch (props.tab) {
    case 'overview':
      return <Overview view={overview} />;
    case 'comps':
      return <Competencies view={competencies} />;
    case 'grades':
      return <Grades view={grades} />;
    case 'work':
      return <Work view={work} />;
    case 'evidence':
      return <Notes view={notes} asked={props.observation} />;
    case 'profile':
      return <Profile view={profile} sent={props.sent} />;
  }
}
