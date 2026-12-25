// The words of Groups Asking and Change Groups, as today's (teacher/team-asking.ts, team-change.ts).
export const LABELS = {
  sayNo: 'Say No',
  change: 'Change',
  ok: 'OK',
  later: 'Later',
  close: 'Close',
  changed: 'Changed · Check Again',
  changeGroups: 'Change Groups',
  way: 'How students work',
  notInGroup: 'Not in a Group',
  newGroup: 'New Group',
  madeByStudents: 'Made by Students',
  cancel: 'Cancel',
  saveGroups: 'Save Groups',
  graded: 'Graded',
  writing: 'Writing',
} as const;

const NOBODY = 'A Student';

/** "1 Photo", "3 Photos". */
export const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** "Ana", "Ana and Ben", "Ana, Ben and Cam". */
export const listed = (names: readonly string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

export const nameOr = (name: string | undefined): string => name || NOBODY;
