// "3 Groups Asking to Work Together": each group, who is in it, when it asked and what it has added so far.
import type { GroupAsking } from '../../../data-api/groupsAsking.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { counted, LABELS } from './labels.ts';

export const askingTitle = (count: number): string => `${counted(count, 'Group', 'Groups')} Asking to Work Together`;

export const okAllName = (count: number): string => (count === 1 ? LABELS.ok : `OK All ${count}`);

/** "Asked Tue 9:42". */
function askedWords(askedAt: string): string {
  const at = new Date(askedAt);
  if (Number.isNaN(at.getTime())) return 'Asked';
  const day = at.toLocaleDateString('en-CA', { weekday: 'short' });
  return `Asked ${day} ${at.getHours() % 12 || 12}:${String(at.getMinutes()).padStart(2, '0')}`;
}

/** "2 photos, writing added so far". With nothing added, how large a big group is. */
function addedWords({ photos, hasWriting, parts, studentIds }: GroupAsking): string {
  const added = [
    photos > 0 && counted(photos, 'photo', 'photos'),
    hasWriting && 'writing',
    parts > 0 && counted(parts, 'recorded part', 'recorded parts'),
  ].filter(Boolean);
  if (added.length) return `${added.join(', ')} added so far`;
  return studentIds.length >= 5 ? `${studentIds.length} in the group` : 'Nothing added yet';
}

export const noteOf = (group: GroupAsking): string => `${askedWords(group.askedAt)} · ${addedWords(group)}`;

export const membersOf = (
  { studentIds }: { readonly studentIds: readonly StudentId[] },
  students: readonly Student[],
): readonly Student[] => studentIds.flatMap(id => students.find(student => student.id === id) ?? []);
