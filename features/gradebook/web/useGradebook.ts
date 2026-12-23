import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { readAssessments, readCategories } from '../../../data-api/assessments.ts';
import { readClassProblem } from '../../../data-api/classes.ts';
import { readCompetencies, readModules } from '../../../data-api/competencies.ts';
import { readNewestFirst } from '../../../data-api/gradebook.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readOverall } from '../../../data-api/overall.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor, useRest } from '../../../data-api/useDoor.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import { lookForQuizzes, readWaiting } from '../../../data-api/waiting.ts';
import { emptyPage } from '../model/emptyPage.ts';
import type { Filters } from '../model/filters.ts';
import { chips, cleared, filteredWork, shownAssessments, shownStudents } from '../model/filters.ts';
import type { View } from '../model/gridColumns.ts';
import { linkedFilters } from '../model/link.ts';
import type { RowOrder } from '../model/rowOrder.ts';
import { inOrder } from '../model/rowOrder.ts';
import type { Choices } from '../model/sheet.ts';
import { FIRST_CHOICES, showYear } from '../model/sheet.ts';
import type { Show } from '../model/waiting.ts';
import { nextShow, onlyWaiting, showChoices, showNow } from '../model/waiting.ts';
import { readLink, useLink } from './useLink.ts';

/** What the teacher has chosen to look at. It lasts while the page is open on one class, and `onChoices` keeps it for
    coming back. */
function useChoices(classId: ClassId, start: Choices | null, onChoices: (choices: Choices) => void) {
  const [choices, setChoices] = useState<Choices>(
    () => start ?? { ...FIRST_CHOICES, filters: linkedFilters(readLink(), classId, readCompetencies(classId)) },
  );
  const { filters } = choices;
  useLink(classId, filters.students);
  const keep = useEffectEvent(onChoices);
  useEffect(() => keep(choices), [choices]);
  const set = (change: Partial<Choices>) => setChoices(now => ({ ...now, ...change }));
  return {
    ...choices,
    setView: (view: View) => set({ view }),
    setOrder: (order: RowOrder) => set({ order }),
    setSearch: (search: string) => set({ search }),
    setFilters: (changed: Filters) => set({ filters: changed }),
    setShow: (show: Show) => set({ show }),
  };
}

/** How the teacher comes back to the page: with the choices it was left with, and whether they just made an assessment. */
export interface Back {
  readonly choices: Choices | null;
  readonly hasNew: boolean;
}

/** The assessment just made, and whether what the page was left narrowed to hides it. A filter chosen since doesn't
    count: the teacher sees what it does. */
function newOne(back: Back, now: Choices, all: readonly Assessment[], shown: readonly Assessment[]) {
  const id = back.hasNew ? all.at(-1)?.id : undefined;
  if (!id) return { newest: null, isNewHidden: false };
  if (shown.some(piece => piece.id === id)) return { newest: id, isNewHidden: false };
  return { newest: null, isNewHidden: now.filters === back.choices?.filters && now.show === back.choices.show };
}

/** The rows and columns on screen, and what the toolbar and the empty page say of them. */
export function useGradebook(classId: ClassId, back: Back, onChoices: (choices: Choices) => void) {
  const choices = useChoices(classId, back.choices, onChoices);
  useEffect(() => showYear(classId), [classId]);
  const { order, search, filters } = choices;
  const everyone = useDoor(() => readStudents(classId, 'lastName'));
  const everything = useDoor(() => readAssessments(classId));
  const newestFirst = useDoor(readNewestFirst);
  const categories = useDoor(() => readCategories(classId));
  const modules = useDoor(() => readModules(classId));
  const competencies = useDoor(() => readCompetencies(classId));

  const found = useMemo(() => shownStudents(everyone, search, filters.students), [everyone, search, filters.students]);
  const columns = useMemo(() => shownAssessments(everything, filters, newestFirst), [everything, filters, newestFirst]);
  const waiting = useWaiting(classId, found, columns);
  const show = showNow(waiting, choices.show);
  const shown = useMemo(() => onlyWaiting(waiting, show, found, columns), [waiting, show, found, columns]);
  const students = useOrder(classId, shown.students, order);
  const has = { categories, modules, competencies };
  const counts = {
    problem: useDoor(() => readClassProblem(classId)),
    students: everyone.length,
    assessments: everything.length,
    shownStudents: found.length,
    shownAssessments: columns.length,
  };
  return {
    ...choices,
    students,
    assessments: shown.assessments,
    everything,
    ...newOne(back, choices, everything, shown.assessments),
    showNew: () => {
      choices.setFilters(cleared(filters));
      choices.setShow('all');
    },
    filtered: filteredWork(columns, everything),
    waiting,
    show,
    showChoices: showChoices(waiting, show),
    onShow: (pressed: Show) => choices.setShow(nextShow(show, pressed)),
    /** The students the page is narrowed to by name, and the way to change it. */
    only: {
      students: filters.students,
      show: (ids: readonly StudentId[]) => choices.setFilters({ ...filters, students: ids }),
    },
    has,
    chips: chips(filters, has),
    empty: emptyPage(counts, search),
  };
}

/** In order, and the same list back until who is in it or their order changes: a mark that moves nobody draws no row. */
function useOrder(classId: ClassId, students: readonly Student[], order: RowOrder): readonly Student[] {
  const ids = useDoor(() =>
    inOrder(students, order, ({ id }) => readOverall(classId, id))
      .map(({ id }) => id)
      .join('|'),
  );
  return useMemo(() => {
    const place = new Map(ids.split('|').map((id, i) => [id, i]));
    return [...students].sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0));
  }, [ids, students]);
}

/** Counted again once typing rests: it goes through every cell, and a score must show at once. */
function useWaiting(classId: ClassId, students: readonly Student[], columns: readonly Assessment[]): Waiting {
  // React's compiler would leave `rest` out, because nothing below reads it, and never count again.
  'use no memo';
  const rest = useRest();
  useEffect(() => lookForQuizzes(classId), [classId]);
  return useMemo(() => {
    const [studentIds, columnIds] = [students.map(({ id }) => id), columns.map(({ id }) => id)];
    return readWaiting(classId, studentIds, columnIds);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `rest` says when to count again
  }, [rest, classId, students, columns]);
}
