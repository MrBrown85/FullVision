// Whose grade is the group's, settled once, as the teacher saves the groups
// (docs/decisions/2026-12-29-a-mark-on-one-who-joined-a-group.md). Those together before (`was`) have it. One who comes in
// with a grade of their own is graded separately from then on, and one with nothing is noted.
import { hasJoined, noteJoined } from './alone.ts';
import { GroupPress } from './group.ts';
import type { StudentId } from './ids.ts';
import type { Press } from './press.ts';
import type { Cell, Work } from './work.ts';

type Group = readonly StudentId[];

export function settled(press: Press, id: Cell['work'], work: Work, was: readonly Group[], here: Group): void {
  const at = (student: StudentId): GroupPress =>
    new GroupPress(press, work, { student, work: id }, each => here.includes(each));
  const said = work.groups.flatMap(all => {
    const group = all.filter(student => here.includes(student));
    const cores = was.map(before => (before.length > 1 ? group.filter(each => before.includes(each)) : []));
    const core = cores.reduce((most, each) => (each.length > most.length ? each : most), []);
    const incoming = group.filter(student => !core.includes(student));
    return incoming.map(student => ({ student, is: at(student).comesTo(core.length ? core : group, !core.length) }));
  });
  for (const student of here) {
    const is = said.find(each => each.student === student)?.is;
    const mark = press.read({ student, work: id });
    if (is === 'own') press.put({ student, work: id, part: 'separate', put: true });
    if (hasJoined(mark) !== (is === 'new')) press.put({ ...noteJoined(mark, is === 'new'), student, work: id });
  }
}
