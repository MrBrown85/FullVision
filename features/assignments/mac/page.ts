// The whole Assignments page in one answer, for the Mac: its toolbar, its folders and cards, and each card's menu.
import type { AssignView } from '../../../data-api/assignView.ts';
import { readAssignView } from '../../../data-api/assignView.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import type { AssessmentId, CategoryId, ClassId } from '../../../data-api/ids.ts';
import { readOtherClasses, readSections } from '../../../data-api/otherClasses.ts';
import { hasDeleted } from '../../../data-api/recentlyDeleted.ts';
import { classTakesWork } from '../../../data-api/showLists.ts';
import { readStudents } from '../../../data-api/students.ts';
import { readModuleColours } from '../../../data-api/workOrder.ts';
import type { WorkAsked, WorkShow } from '../model/asked.ts';
import { hasFilters, NOTHING_ASKED, openCard, opensFolders, pressShow } from '../model/asked.ts';
import type { WorkList } from '../model/list.ts';
import { matching, readListed, readWorkList } from '../model/list.ts';
import type { MenuLine } from '../model/menu.ts';
import { menuOf } from '../model/menu.ts';
import type { CardReturn } from '../model/returning.ts';
import { readCardReturn } from '../model/returning.ts';
import { keepListed } from '../model/show.ts';

export interface CardMenuLine {
  /** `everyone:4` and `module:<id>` name what they are for. */
  readonly id: string;
  readonly name: string;
  /** Why it can't be chosen. '' when it can. */
  readonly off: string;
  /** The list it opens beside it, in groups. */
  readonly lines: readonly (readonly CardMenuLine[])[];
}

interface CardLeads {
  readonly menu: readonly (readonly CardMenuLine[])[];
  /** Return 3 Graded. Null while nothing waits. */
  readonly returns: CardReturn | null;
}

interface FilterCategory {
  readonly id: CategoryId;
  readonly name: string;
  /** Its dot. */
  readonly colour: string;
  readonly isOn: boolean;
}

interface Section {
  readonly id: ClassId;
  readonly name: string;
  readonly shortName: string;
}

export interface WorkPage {
  /** As it was asked, with what Show has listed since. */
  readonly asked: WorkAsked;
  readonly view: AssignView;
  readonly list: WorkList;
  readonly cards: Readonly<Record<AssessmentId, CardLeads>>;
  readonly categories: readonly FilterCategory[];
  readonly hasFilters: boolean;
  /** This class and its other sections. None in a class with none. */
  readonly sections: readonly Section[];
  readonly hasOthers: boolean;
  readonly hasDeleted: boolean;
  /** Who every card is for. '' for the whole class. */
  readonly student: string;
  readonly colours: readonly string[];
  /** Nothing is kept of a folder closed while a search or a filter opens them. */
  readonly opensFolders: boolean;
}

const lineOf = ({ id, name, off = '', lines = [] }: MenuLine): CardMenuLine => ({
  id,
  name,
  off,
  lines: lines.map(group => group.map(lineOf)),
});

/** What Show has listed stays until it changes, so a card graded never leaves mid-task. */
function held(classId: ClassId, asked: WorkAsked): WorkAsked {
  if (asked.show === 'all' || !classTakesWork(classId)) return asked;
  const { assignments, lists } = readListed(classId, asked.student);
  return keepListed(matching(assignments, asked), lists, asked);
}

export function readWorkPage(classId: ClassId, asked: WorkAsked): WorkPage {
  const now = held(classId, asked);
  const list = readWorkList(classId, now);
  const cards = [...list.folders.flatMap(folder => folder.cards), ...list.loose];
  const leads = ({ id, isDraft }: (typeof cards)[number]): CardLeads => ({
    // Delete waits for what the Mac asks before it: left in, it would be a line that does nothing.
    menu: menuOf(classId, id, now, list.isNarrowed)
      .map(group => group.filter(({ does }) => does !== 'delete').map(lineOf))
      .filter(group => group.length > 0),
    returns: isDraft || now.student ? null : readCardReturn(classId, id),
  });
  return {
    asked: now,
    view: readAssignView(),
    list,
    cards: Object.fromEntries(cards.map(card => [card.id, leads(card)])),
    categories: readCategories(classId).map(({ id, name, pill }) => ({
      id,
      name,
      colour: pill.words,
      isOn: now.categories.includes(id),
    })),
    hasFilters: hasFilters(now),
    sections: readSections(classId).map(({ id, name, shortName }) => ({ id, name, shortName })),
    hasOthers: readOtherClasses(classId).length > 0,
    hasDeleted: hasDeleted(classId),
    student: readStudents(classId, 'lastName').find(({ id }) => id === now.student)?.name ?? '',
    colours: readModuleColours(),
    opensFolders: opensFolders(now),
  };
}

/** What a visit to the page starts with. A link opens a card, or presses one of Show's choices. */
export function openWork(open: AssessmentId | null, show: WorkShow | null): WorkAsked {
  const shown = show ? pressShow(NOTHING_ASKED, show) : NOTHING_ASKED;
  return open ? openCard(shown, open) : shown;
}
