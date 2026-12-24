import type { ReactNode } from 'react';
import { readHandIns } from '../../../data-api/studentHandIns.ts';
import type { StudentFigures } from '../../../data-api/studentPage.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { StudentTabId } from '../model/tabs.ts';
import { Competencies } from './Competencies.tsx';
import { Grades } from './Grades.tsx';
import { Overview } from './Overview.tsx';
import { Profile } from './Profile.tsx';
import { useCompetencyView } from './useCompetencyView.ts';
import { useGradesView } from './useGradesView.ts';
import { useOverviewView } from './useOverviewView.ts';
import { useProfileView } from './useProfileView.ts';
import { useWays } from './ways.ts';
import { useWorkView } from './useWorkView.ts';
import { useFirstPictures, Work } from './Work.tsx';

/** What the open tab holds. How the teacher has each tab is kept here, so another tab and back changes nothing. */
export function TabPart(props: {
  readonly tab: StudentTabId;
  /** Whether what the student sent has come. */
  readonly sent: StudentFigures['sent'];
  readonly children: ReactNode;
}) {
  const { classId, studentId } = useWays();
  const overview = useOverviewView(studentId);
  const competencies = useCompetencyView(studentId);
  const grades = useGradesView(studentId);
  const work = useWorkView(studentId);
  const profile = useProfileView(studentId);
  useFirstPictures(useDoor(() => readHandIns(classId, studentId)));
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
      return props.children;
    case 'profile':
      return <Profile view={profile} sent={props.sent} />;
  }
}
