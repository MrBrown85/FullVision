// The page's tabs: which one is open, and the one figure under each name.
import type { SentLoads, StudentFigures } from '../../../data-api/studentPage.ts';
import { LABELS } from './labels.ts';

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

/** What the address asks for, and what the screen remembers. */
export interface StudentPageLink {
  /** The tab and the observation the link names, '' for none. */
  readonly tab: string;
  readonly observation: string;
  /** Whether the Work tab has shown since the page opened. */
  readonly hadWork: boolean;
}

/** The tab the link names. With none named: Observations for a link to one observation, then the `last` one opened on this
 * device, then Overview. Work is passed over while it isn't shown, but goes to Overview if it was `hadWork`: it left while the page was
 * open. */
export function openTab(link: StudentPageLink & { readonly last: string; readonly hasWork: boolean }): StudentTabId {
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
  /** '' while it isn't known. */
  readonly figure: string;
  /** What needs the teacher, as a badge: work missing, or something to grade or answer. */
  readonly needs: TabNeeds | null;
}

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;
const plain = (figure: string) => ({ figure, needs: null });
const todo = (figure: string) => ({ figure, needs: 'todo' as const });

const BLANK = plain('');
const WAITS = { reading: BLANK, failed: plain(LABELS.notLoaded) };

/** What a count says once its part is `here`. None may be said only of a class known to be whole. */
const once = <T>(load: SentLoads[keyof SentLoads], isKnown: boolean, says: T) =>
  load !== 'here' ? WAITS[load] : isKnown ? says : BLANK;

function competencies({ competencies: all, scored, proficient }: StudentFigures, isLetterOnly: boolean): string {
  if (!scored) return 'Not Scored';
  return isLetterOnly ? `${scored} of ${all} Scored` : `${proficient} of ${all} Proficient`;
}

/** Goals show only where there are no reflections, so not while those may still come. */
function profile({ goals, reflections, sent }: StudentFigures, isWhole: boolean) {
  if (reflections && sent.feedback !== 'here') return WAITS[sent.feedback];
  if (reflections?.waiting) return todo(`${reflections.waiting} to Answer`);
  if (reflections?.count) return plain(counted(reflections.count, 'Reflection'));
  return once(sent.answers, goals !== null && (isWhole || goals > 0), plain(counted(goals ?? 0, 'Goal')));
}

/** Every tab but Work, which shows only where there is or can be some. Unless the class `isWhole`, a figure that would say
 * none is left out: it may be only that it hasn't come. */
export function tabsOf(says: StudentFigures, isWhole: boolean): readonly StudentTab[] {
  const { work } = says;
  const known = (count: number, figure: string) => (count || isWhole ? plain(figure) : BLANK);
  const missing = says.missing.length;
  const figures = {
    overview: missing ? { figure: `${missing} Missing`, needs: 'missing' as const } : known(0, '0 Missing'),
    comps: known(says.scored, competencies(says, says.level === null)),
    grades: known(says.assessments, counted(says.assessments, 'Piece')),
    work: once(
      says.sent.work,
      isWhole || Boolean(work?.pieces),
      work?.toGrade ? todo(`${work.toGrade} to Grade`) : plain(counted(work?.pieces ?? 0, 'Piece')),
    ),
    evidence: known(says.notes, counted(says.notes, 'Note')),
    profile: profile(says, isWhole),
  };
  return TABS.filter(({ id }) => id !== 'work' || work).map(tab => ({ ...tab, ...figures[tab.id] }));
}
