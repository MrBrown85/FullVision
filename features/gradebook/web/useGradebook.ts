import { useEffect, useMemo, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { readAssessments, readCategories } from '../../../data-api/assessments.ts';
import { readClassProblem, readClassState, showYear } from '../../../data-api/classes.ts';
import { readCompetencies, readModules } from '../../../data-api/competencies.ts';
import { readNewestFirst } from '../../../data-api/gradebook.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readOverall } from '../../../data-api/overall.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { canTryAgain } from '../../../data-api/saving.ts';
import { useDoor, useRest } from '../../../data-api/useDoor.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import { lookForQuizzes, readWaiting } from '../../../data-api/waiting.ts';
import { emptyPage } from '../model/emptyPage.ts';
import type { Filters } from '../model/filters.ts';
import { chips, filteredWork, filtersNow, shownAssessments, shownStudents } from '../model/filters.ts';
import type { Link } from '../model/link.ts';
import { linkedFilters } from '../model/link.ts';
import type { RowOrder } from '../model/rowOrder.ts';
import { inOrder } from '../model/rowOrder.ts';
import { FIRST_CHOICES } from '../model/sheet.ts';
import type { Show } from '../model/waiting.ts';
import { nextShow, onlyWaiting, showChoices, showNow } from '../model/waiting.ts';
import { useLink } from './useLink.ts';
import { useTryAgain } from './useTryAgain.ts';

/** What the teacher has chosen to look at. It lasts while the page is open on one class. */
function useChoices(classId: ClassId, link: Link) {
  const [order, setOrder] = useState<RowOrder>(FIRST_CHOICES.order);
  const [search, setSearch] = useState(FIRST_CHOICES.search);
  const [filters, setFilters] = useState<Filters>(() => linkedFilters(link, classId, readCompetencies(classId)));
  const [chosen, setChosen] = useState<Show>(FIRST_CHOICES.show);
  useLink(classId, link, filters);
  return { order, setOrder, search, setSearch, filters, setFilters, chosen, setChosen };
}

/** The rows and columns on screen, and what the toolbar and the empty page say of them. `link` is what the address asks for. */
export function useGradebook(classId: ClassId, link: Link) {
  const choices = useChoices(classId, link);
  useEffect(() => showYear(classId), [classId]);
  const { order, search } = choices;
  const filters = useDoor(() => filtersNow(choices.filters));
  const everyone = useDoor(() => readStudents(classId, 'lastName'));
  const everything = useDoor(() => readAssessments(classId));
  const newestFirst = useDoor(readNewestFirst);
  const categories = useDoor(() => readCategories(classId));
  const modules = useDoor(() => readModules(classId));
  const competencies = useDoor(() => readCompetencies(classId));
  const found = useMemo(() => shownStudents(everyone, search, filters.students), [everyone, search, filters.students]);
  const columns = useMemo(() => shownAssessments(everything, filters, newestFirst), [everything, filters, newestFirst]);
  const waiting = useWaiting(classId, found, columns);
  const show = showNow(waiting, choices.chosen);
  const shown = useMemo(() => onlyWaiting(waiting, show, found, columns), [waiting, show, found, columns]);
  const students = useOrder(classId, shown.students, order);
  const again = useTryAgain(classId);
  const has = { categories, modules, competencies };
  const counts = {
    problem: useDoor(() => readClassProblem(classId)),
    state: again.stateShown(useDoor(() => readClassState(classId))),
    canTryAgain: useDoor(canTryAgain),
    students: everyone.length,
    assessments: everything.length,
    shownStudents: found.length,
    shownAssessments: columns.length,
  };
  return {
    ...choices,
    filters,
    students,
    assessments: shown.assessments,
    everything,
    filtered: filteredWork(columns, everything),
    waiting,
    show,
    showChoices: showChoices(waiting, show),
    onShow: (pressed: Show) => choices.setChosen(nextShow(show, pressed)),
    /** The students the page is narrowed to by name, and the way to change it. */
    only: {
      students: filters.students,
      show: (ids: readonly StudentId[]) => choices.setFilters({ ...filters, students: ids }),
    },
    has,
    chips: chips(filters, has),
    empty: emptyPage(counts, search),
    again,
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
  // Asked again once changes stop: the class may not be here yet as the page opens, and more answers may have come in.
  useEffect(() => lookForQuizzes(classId), [rest, classId]);
  return useMemo(() => {
    const [studentIds, columnIds] = [students.map(({ id }) => id), columns.map(({ id }) => id)];
    return readWaiting(classId, studentIds, columnIds);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `rest` says when to count again
  }, [rest, classId, students, columns]);
}
