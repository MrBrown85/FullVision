import { useState } from 'react';
import type { CompetencyId } from '../../../data-api/ids.ts';
import { useUncovered } from '../../../data-api/useUncovered.ts';
import type { CompetencySort } from '../model/competencies.ts';
import { useKept } from './useKept.ts';

/** How the teacher has the Competencies tab: its order, the rows open, and the private notes showing in them. */
export function useCompetencyView() {
  const { uncovered, toggle } = useUncovered();
  const [sort, onSort] = useKept<CompetencySort>('sort', 'map', ['map', 'lowest']);
  const [open, setOpen] = useState<readonly CompetencyId[]>([]);
  const onToggle = (id: CompetencyId) => setOpen(open.includes(id) ? open.filter(each => each !== id) : [...open, id]);
  /** The one competency whose level is being set by hand. */
  const [setting, onSetting] = useState<CompetencyId | null>(null);
  return { sort, onSort, open, onToggle, setting, onSetting, uncovered, onShow: toggle };
}

export type CompetencyView = ReturnType<typeof useCompetencyView>;
