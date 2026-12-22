import { useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Added, NewObservation } from '../../../data-api/observations.ts';
import { addObservation } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';

interface Sent {
  readonly added: Added;
  /** The ones it wasn't kept for. */
  readonly left: readonly Student[];
  /** The ones it was, who aren't flagged. */
  readonly flagless: readonly Student[];
}

/** The students an observation is for, and the ones to choose from. `canChange`: they were a list to start from. */
export function useWho(classId: ClassId, first: readonly Student[], canChange: boolean) {
  const everyone = useDoor(() => readStudents(classId, 'lastName'));
  const [students, setStudents] = useState(first);
  const [isPicking, setIsPicking] = useState(false);
  const include = (more: readonly Student[]): readonly Student[] => {
    const all = [...students, ...more.filter(({ id }) => !students.some(each => each.id === id))];
    setStudents(all);
    return all;
  };
  const toggle = (student: Student) => {
    const isIn = students.some(({ id }) => id === student.id);
    setStudents(isIn ? students.filter(({ id }) => id !== student.id) : [...students, student]);
  };
  /** One observation for each. */
  const send = (whom: readonly Student[], note: Omit<NewObservation, 'studentId'>): Sent => {
    const all = whom.map(student => ({
      student,
      added: addObservation(classId, { ...note, studentId: student.id }),
    }));
    const isKept = (added: Added) => added === 'added' || added === 'no room';
    const kept = all.filter(({ added }) => isKept(added)).map(({ student }) => student.id);
    const left = all.filter(({ added }) => !isKept(added)).map(({ student }) => student);
    // Only those are tried again.
    if (kept.length && canChange) setStudents(left);
    return {
      added: all.find(({ added }) => added !== 'added')?.added ?? 'added',
      left,
      flagless: everyone.filter(({ id, flagged }) => !flagged && kept.includes(id)),
    };
  };
  // Where they are fixed, @name stays in the words.
  const named = canChange ? everyone : [];
  return { students, include, toggle, send, canChange, everyone, named, isPicking, setIsPicking };
}
