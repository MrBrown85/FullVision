import { useState } from 'react';
import { readClassDetails } from '../../../data-api/classDetails.ts';
import { readStudentRows } from '../../../data-api/classStudents.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readWithdrawn } from '../../../data-api/enrolment.ts';
import { saveImport } from '../../../data-api/importRoster.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { isKnown } from '../model/importColumns.ts';
import type { Counts, ImportPlan, Ticks } from '../model/importPlan.ts';
import { blanksIn, countPlan, planImport, wantedOf } from '../model/importPlan.ts';
import type { Answers } from '../model/importMatch.ts';
import { nameSaid } from '../model/importMatch.ts';
import type { Blank } from '../model/importWords.ts';
import { footAgain, footFirst } from '../model/importWords.ts';
import type { ReadList } from '../model/listColumns.ts';
import { hasNames } from '../model/listColumns.ts';
import type { Fixes } from '../model/listStudents.ts';

/** What an import did, for the panel after it. */
export interface Imported {
  readonly counts: Counts;
  readonly added: readonly { readonly id: StudentId; readonly name: string }[];
  readonly blanks: readonly (Blank & { readonly id: StudentId })[];
}

/** Saves what is ticked. Null when it couldn't. */
function saved(classId: ClassId, plan: ImportPlan): Imported | null {
  const wanted = wantedOf(plan);
  const ids = saveImport(classId, wanted);
  if (!ids) return null;
  const added = wanted.added.flatMap((student, at) => {
    const id = ids[at];
    return id ? [{ id, name: nameSaid(student) }] : [];
  });
  const lines = plan.added.filter(({ isOn }) => isOn).map(({ student }) => student.line);
  const blanks = blanksIn(plan).flatMap(({ line, what, student }) => {
    const id = ids[lines.indexOf(line)];
    const missing: Blank['what'] = what === 'number' ? 'student number' : 'birthday';
    return id ? [{ id, name: nameSaid(student), what: missing }] : [];
  });
  return { counts: countPlan(plan), added, blanks };
}

/** A class list being checked. It is held only here, and goes when it is saved or cancelled. */
export function useImport(classId: ClassId, start: ReadList, onDone: (imported: Imported) => void) {
  const roster = useDoor(() => readStudentRows(classId, 'lastName'));
  const className = useDoor(() => readClassDetails(classId)?.name ?? '');
  const [list, setList] = useState(start);
  const [fixes, setFixes] = useState<Fixes>(new Map());
  const [ticks, setTicks] = useState<Ticks>(new Map());
  const [isChecking, setIsChecking] = useState(!isKnown(start));
  const [answers, setAnswers] = useState<Answers>(new Map());
  const withdrawn = useDoor(() => readWithdrawn(classId));
  const plan = planImport(list, fixes, { roster, withdrawn }, ticks, answers);
  // With someone withdrawn in the file, there is more to say than who is added.
  const isFirst = roster.length + plan.returning.length + plan.asked.length === 0;
  const foot = isFirst ? footFirst(plan, className, !isChecking) : footAgain(plan);
  const save = () => {
    const imported = saved(classId, plan);
    if (imported) onDone(imported);
  };
  return {
    list,
    plan,
    fixes,
    isFirst,
    isChecking,
    className,
    foot: { ...foot, mayGo: foot.mayGo && hasNames(list) },
    save,
    check: () => setIsChecking(true),
    /** Reads the file another way. What is ticked stays ticked. */
    readAs: (to: ReadList) => {
      setIsChecking(true);
      setList(to);
    },
    fix: (line: number, what: 'name' | 'number' | 'born' | 'pronouns', text: string) =>
      setFixes(was => {
        const { [what]: _, ...others } = was.get(line) ?? {};
        const isKept = text !== '' || what === 'pronouns';
        return new Map(was).set(line, isKept ? { ...others, [what]: text } : others);
      }),
    /** Same Student or New Student, for one row. */
    answer: (line: number, is: 'same' | 'new') => setAnswers(was => new Map(was).set(line, is)),
    tick: (keys: readonly string[], isOn: boolean) =>
      setTicks(was => new Map([...was, ...keys.map(key => [key, isOn] as const)])),
  };
}

export type Importing = ReturnType<typeof useImport>;
