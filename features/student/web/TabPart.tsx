import type { ReactNode } from 'react';
import type { StudentTabId } from '../model/tabs.ts';
import { readHandIns } from '../../../data-api/studentHandIns.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Competencies } from './Competencies.tsx';
import { useCompetencyView } from './useCompetencyView.ts';
import { Grades } from './Grades.tsx';
import { useGradesView } from './useGradesView.ts';
import { Overview } from './Overview.tsx';
import { useOverviewView } from './useOverviewView.ts';
import { useWorkView } from './useWorkView.ts';
import { useWays } from './ways.ts';
import { useFirstPictures, Work } from './Work.tsx';

/** What the open tab holds. How the teacher has each tab is kept here, so another tab and back changes nothing. */
export function TabPart({ tab, children }: { readonly tab: StudentTabId; readonly children: ReactNode }) {
  const { classId, studentId } = useWays();
  const competencies = useCompetencyView(studentId);
  const grades = useGradesView(studentId);
  const work = useWorkView(studentId);
  useFirstPictures(useDoor(() => readHandIns(classId, studentId)));
  const overview = useOverviewView(studentId);
  if (tab === 'overview') return <Overview view={overview} />;
  if (tab === 'work') return <Work view={work} />;
  if (tab === 'grades') return <Grades view={grades} />;
  if (tab === 'comps') return <Competencies view={competencies} />;
  return children;
}
