import { useState } from 'react';
import type { CompetencyId, StudentId } from '../../../data-api/ids.ts';
import { useUncovered } from '../../../data-api/useUncovered.ts';
import type { CompetencySort } from '../model/competencies.ts';
import { useKept } from './useKept.ts';

/** How the teacher has the Competencies tab. The page holds it, so another tab and back changes nothing; the next student
 * starts with every row closed. */
export function useCompetencyView(studentId: StudentId) {
  const { uncovered, toggle } = useUncovered();
  const [sort, onSort] = useKept<CompetencySort>('sort', 'map', ['map', 'lowest']);
  const [opened, setOpened] = useState<{ readonly of: StudentId; readonly ids: readonly CompetencyId[] }>();
  const open = opened?.of === studentId ? opened.ids : [];
  const onToggle = (id: CompetencyId) =>
    setOpened({ of: studentId, ids: open.includes(id) ? open.filter(each => each !== id) : [...open, id] });
  /** The one competency whose level is being set by hand. */
  const [setting, onSetting] = useState<CompetencyId | null>(null);
  return { sort, onSort, open, onToggle, setting, onSetting, uncovered, onShow: toggle };
}

export type CompetencyView = ReturnType<typeof useCompetencyView>;
