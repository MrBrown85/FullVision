import type { ReactNode } from 'react';
import type { StudentTabId } from '../model/tabs.ts';
import { Competencies } from './Competencies.tsx';
import { useCompetencyView } from './useCompetencyView.ts';
import { useWays } from './ways.ts';

/** What the open tab holds. How the teacher has each tab is kept here, so another tab and back changes nothing. */
export function TabPart({ tab, children }: { readonly tab: StudentTabId; readonly children: ReactNode }) {
  const { studentId } = useWays();
  const competencies = useCompetencyView(studentId);
  if (tab === 'comps') return <Competencies view={competencies} />;
  return children;
}
