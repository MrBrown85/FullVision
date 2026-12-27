// What the person signed in may do in a class: what their place in it says. The database has the last word either way.
import type { may as mayToday } from '../data-api/access.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

const LEVELS = ['none', 'view', 'edit', 'manage'] as const;
type Access = Parameters<typeof mayToday>[1];

export function accessTo(classId: ClassId): Access {
  const role = layer()
    .classes.read()
    .find(({ id }) => id === classId)?.role;
  return role === 'owner' ? 'manage' : (role ?? 'none');
}

export const may = (classId: ClassId, need: Access): boolean =>
  LEVELS.indexOf(accessTo(classId)) >= LEVELS.indexOf(need);
