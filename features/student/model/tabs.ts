// The page's tabs: which one is open, and the one figure under each name.
import type { StudentHeader, TabCounts } from '../../../data-api/studentPage.ts';

const NAMES = {
  overview: 'Overview',
  comps: 'Competencies',
  grades: 'Grades',
  work: 'Work',
  evidence: 'Observations',
  profile: 'Learner Profile',
} as const;
/** As the address says it, which old links still do. */
export type TabId = keyof typeof NAMES;
const TABS = ['overview', 'comps', 'grades', 'work', 'evidence', 'profile'] as const satisfies readonly TabId[];

/** The tabs of the page before Grades and Learner Profile took them in. */
const OLD: Readonly<Record<string, TabId>> = { goals: 'profile', assess: 'grades', breakdown: 'grades' };

const toTab = (name: string): TabId | null => OLD[name] ?? TABS.find(id => id === name) ?? null;

/** The tab the link names. With none named: Observations for a link to one observation, then the tab last opened on this
 * device. Overview when there is none of these, or the one there is isn't shown. */
export function openTab(link: {
  readonly tab: string;
  readonly observation: string;
  readonly last: string;
  readonly hasWork: boolean;
}): TabId {
  const tab = toTab(link.tab) ?? (link.observation ? 'evidence' : toTab(link.last));
  return tab && (tab !== 'work' || link.hasWork) ? tab : 'overview';
}

export interface Tab {
  readonly id: TabId;
  readonly name: string;
  readonly figure: string;
  /** What needs the teacher, as a badge: work missing, or something to grade or answer. */
  readonly needs: 'missing' | 'todo' | null;
}

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;
const plain = (figure: string) => ({ figure, needs: null });
const todo = (figure: string) => ({ figure, needs: 'todo' as const });

function competencies({ competencies: all, scored, proficient }: TabCounts, isLetterOnly: boolean): string {
  if (!scored) return 'Not Scored';
  return isLetterOnly ? `${scored} of ${all} Scored` : `${proficient} of ${all} Proficient`;
}

function profile({ goals, reflections }: TabCounts) {
  if (reflections?.waiting) return todo(`${reflections.waiting} to Answer`);
  return plain(reflections?.count ? counted(reflections.count, 'Reflection') : counted(goals, 'Goal'));
}

/** Every tab but Work, which shows only where there is or can be some. */
export function tabsOf(counts: TabCounts, { level }: Pick<StudentHeader, 'level'>): readonly Tab[] {
  const { missing, work } = counts;
  const figures = {
    overview: { figure: `${missing} Missing`, needs: missing ? ('missing' as const) : null },
    comps: plain(competencies(counts, level === null)),
    grades: plain(counted(counts.assessments, 'Piece')),
    work: work?.toGrade ? todo(`${work.toGrade} to Grade`) : plain(counted(work?.pieces ?? 0, 'Piece')),
    evidence: plain(counted(counts.notes, 'Note')),
    profile: profile(counts),
  };
  return TABS.filter(id => id !== 'work' || work).map(id => ({ id, name: NAMES[id], ...figures[id] }));
}
