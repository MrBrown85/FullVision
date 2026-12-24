// What the person signed in may do in a class. No screen assumes they own it: it asks here. Today everyone in a class
// owns it, so the answer is always "manage". When classes can be shared, this is the one place that learns it. The
// database's own access rules have the last word either way.
import { fieldsOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { COURSES } from '../shared/data.ts';

const LEVELS = ['none', 'view', 'edit', 'manage'] as const;
/** view: see it. edit: mark and comment. manage: settings, roster, sharing, deleting. Each includes the one before. */
type Access = (typeof LEVELS)[number];

export function accessTo(classId: ClassId): Access {
  return Object.hasOwn(fieldsOf(COURSES), classId) ? 'manage' : 'none';
}

export const may = (classId: ClassId, need: Access): boolean =>
  LEVELS.indexOf(accessTo(classId)) >= LEVELS.indexOf(need);
