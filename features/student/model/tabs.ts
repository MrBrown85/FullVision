// The page's tabs: which one is open, and the one figure under each name.
import type { StudentFigures } from '../../../data-api/studentPage.ts';

/** The tab's name in the address, the one today's FullVision uses. */
export type StudentTabId = 'overview' | 'comps' | 'grades' | 'work' | 'evidence' | 'profile';

const TABS: readonly { readonly id: StudentTabId; readonly name: string }[] = [
  { id: 'overview', name: 'Overview' },
  { id: 'comps', name: 'Competencies' },
  { id: 'grades', name: 'Grades' },
  { id: 'work', name: 'Work' },
  { id: 'evidence', name: 'Observations' },
  { id: 'profile', name: 'Learner Profile' },
];

/** The tabs of the page before Grades and Learner Profile took them in. */
const OLD: Readonly<Record<string, StudentTabId>> = { goals: 'profile', assess: 'grades', breakdown: 'grades' };

const tabCalled = (name: string): StudentTabId | null => OLD[name] ?? TABS.find(tab => tab.id === name)?.id ?? null;

/** The tab a link asks for: the one it names, or Observations when it is to one observation. */
export const tabLinked = (tab: string, observation: string, toTab = tabCalled): StudentTabId | null =>
  toTab(tab) ?? (observation ? 'evidence' : null);

interface StudentLink {
  readonly tab: string;
  readonly observation: string;
  /** The tab last opened on this device. */
  readonly last: string;
  readonly hasWork: boolean;
  readonly hadWork: boolean;
}

/** The tab the link names. With none named: Observations for a link to one observation, then the last one opened, then
 * Overview. Work is passed over while it isn't shown, but goes to Overview if it was `hadWork`: it left while the page was
 * open. */
export function openTab(link: StudentLink): StudentTabId {
  const toTab = (name: string): StudentTabId | null => {
    const id = tabCalled(name);
    if (id !== 'work' || link.hasWork) return id;
    return link.hadWork ? 'overview' : null;
  };
  return tabLinked(link.tab, link.observation, toTab) ?? toTab(link.last) ?? 'overview';
}

type TabNeeds = 'missing' | 'todo';

export interface StudentTab {
  readonly id: StudentTabId;
  readonly name: string;
  readonly figure: string;
  /** What needs the teacher, as a badge: work missing, or something to grade or answer. */
  readonly needs: TabNeeds | null;
}

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;
const plain = (figure: string) => ({ figure, needs: null });
const todo = (figure: string) => ({ figure, needs: 'todo' as const });

function competencies({ competencies: all, scored, proficient }: StudentFigures, isLetterOnly: boolean): string {
  if (!scored) return 'Not Scored';
  return isLetterOnly ? `${scored} of ${all} Scored` : `${proficient} of ${all} Proficient`;
}

function profile({ goals, reflections }: StudentFigures) {
  if (reflections?.waiting) return todo(`${reflections.waiting} to Answer`);
  return plain(reflections?.count ? counted(reflections.count, 'Reflection') : counted(goals, 'Goal'));
}

/** Every tab but Work, which shows only where there is or can be some. */
export function tabsOf(says: StudentFigures): readonly StudentTab[] {
  const { work } = says;
  const missing = says.missing.length;
  const figures = {
    overview: { figure: `${missing} Missing`, needs: missing ? ('missing' as const) : null },
    comps: plain(competencies(says, says.level === null)),
    grades: plain(counted(says.assessments, 'Piece')),
    work: work?.toGrade ? todo(`${work.toGrade} to Grade`) : plain(counted(work?.pieces ?? 0, 'Piece')),
    evidence: plain(counted(says.notes, 'Note')),
    profile: profile(says),
  };
  return TABS.filter(({ id }) => id !== 'work' || work).map(tab => ({ ...tab, ...figures[tab.id] }));
}
