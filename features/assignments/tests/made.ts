// An assessment and a module made for a test.
import type { Assignment } from '../../../data-api/classAssignments.ts';
import type { Module } from '../../../data-api/competencies.ts';
import { toAssessmentId, toModuleId } from '../../../data-api/ids.ts';

const ESSAYS = { name: 'Essays', fill: '', words: '', weight: 30, isGone: false };

export const madeWork = (title: string, more: Partial<Assignment> = {}): Assignment => ({
  id: toAssessmentId(title),
  title,
  description: '',
  isDraft: false,
  moduleId: null,
  assigned: '2026-10-10',
  due: '',
  category: ESSAYS,
  scoring: 'levels',
  points: '100',
  rubric: null,
  factor: '',
  factorTimes: '1',
  coreCompetencies: [],
  together: null,
  counts: { missing: 0, toGrade: 0, toReturn: 0, returned: 0 },
  categoryId: null,
  seek: title.toLowerCase(),
  isUngraded: false,
  ...more,
});

export const madeModule = (name: string): Module => ({ id: toModuleId(name), name, colour: '' });
