// The two panels over the boxes, to read beside the comment: every skill, and every observation of the student.
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { readClassObservations } from '../../../data-api/classObservations.ts';
import { levelName, levelStep, levelText, readFolderOf } from '../../../data-api/commentFacts.ts';
import { TYPES } from '../../../data-api/observations.ts';
import type { ObservationType } from '../../../data-api/observations.ts';
import type { Desk } from './desk.ts';
import { sinceReport } from './facts.ts';

interface SkillLine {
  readonly id: string;
  readonly name: string;
  /** "3.4 · 5 pieces" */
  readonly figure: string;
  readonly change: string;
  readonly word: string;
  /** 1 to 4, for its colour. */
  readonly step: number;
}

interface SkillGroup {
  readonly name: string;
  readonly count: string;
  readonly skills: readonly SkillLine[];
}

export interface SkillsPanel {
  /** "12 skills · so far this year · change since the Report 1 report" */
  readonly about: string;
  readonly groups: readonly SkillGroup[];
}

const plural = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

/** Every skill with a mark, by its folder. */
export function skillsPanel(desk: Desk): SkillsPanel {
  const { facts, place } = desk;
  const folders = readFolderOf(place.classId);
  const skills = facts.comps.filter(({ level }) => level > 0);
  const hasFolders = skills.some(({ id }) => folders[id]);
  const groups = new Map<string, SkillLine[]>();
  for (const skill of skills) {
    const name = hasFolders ? (folders[skill.id] ?? 'Other Skills') : 'All Skills';
    const line: SkillLine = {
      id: skill.id,
      name: skill.name,
      figure: `${levelText(place.classId, skill.level)} · ${plural(skill.scores.length, 'piece')}`,
      change: sinceReport(desk, skill) || (facts.lastReport ? 'No change' : ''),
      word: levelName(place.classId, skill.level) || levelText(place.classId, skill.level),
      step: levelStep(skill.level),
    };
    groups.set(name, [...(groups.get(name) ?? []), line]);
  }
  const since = facts.lastReport ? ` · change since the ${facts.lastReport.label} report` : '';
  return {
    about: `${plural(skills.length, 'Skill')} · so far this year${since}`,
    groups: [...groups].map(([name, own]) => ({ name, count: plural(own.length, 'Skill'), skills: own })),
  };
}

export type CommentNoteFilter = 'strength' | 'growth' | 'concern' | 'note' | 'all';

/** The newest first. */
export const notesOf = ({ place }: Pick<Desk, 'place'>): readonly ClassObservation[] =>
  readClassObservations(place.classId).filter(({ studentId }) => studentId === place.studentId);

const TYPE_NAMES: Readonly<Record<CommentNoteFilter, readonly [name: string, tip: string]>> = {
  strength: ['Strength', 'Show strengths'],
  growth: ['Growth', 'Show growth'],
  concern: ['Concern', 'Show concerns'],
  note: ['Note', 'Show notes'],
  all: ['All', 'Show all observations'],
};

export const typeName = (type: ObservationType | null): string => (type ? TYPE_NAMES[type][0] : '');

export interface TypeCount {
  readonly id: CommentNoteFilter;
  readonly name: string;
  readonly tip: string;
  readonly count: number;
}

/** How many of each type. One with no type counts only in All. */
export const countTypes = (notes: readonly ClassObservation[]): readonly TypeCount[] =>
  ([...TYPES, 'all'] as const).map(id => {
    const [name, tip] = TYPE_NAMES[id];
    return { id, name, tip, count: notes.filter(({ type }) => id === 'all' || type === id).length };
  });

interface NoteMonth {
  readonly id: string;
  readonly name: string;
  readonly count: string;
  readonly notes: readonly ClassObservation[];
}

export interface NotesPanel {
  readonly all: number;
  readonly shown: number;
  readonly months: readonly NoteMonth[];
  /** "Term 1 report · Nov 12", before the newest one written by that day. */
  readonly reportLine: { readonly before: string; readonly words: string } | null;
}

const wordsOf = ({ text, tags, type, context, work }: ClassObservation): string =>
  [text, work, context, type, ...tags.map(({ name }) => name)].join(' ').toLowerCase();

const dayOf = (day: string, asks: Intl.DateTimeFormatOptions): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-CA', { ...asks, timeZone: 'UTC' });

/** The notes of one type that hold the words searched for, by month. A private one's words are searched too: the teacher
    asked for them. */
export function notesPanel(desk: Desk, filter: CommentNoteFilter, search: string): NotesPanel {
  const all = notesOf(desk);
  const wanted = search.trim().toLowerCase();
  const shown = all.filter(note => (filter === 'all' || note.type === filter) && wordsOf(note).includes(wanted));
  const months = [...new Set(shown.map(({ day }) => day.slice(0, 7)))];
  const { lastReport } = desk.facts;
  const first = lastReport && shown.find(({ day }) => day <= lastReport.endsOn);
  return {
    all: all.length,
    shown: shown.length,
    months: months.map(id => {
      const notes = shown.filter(({ day }) => day.startsWith(id));
      const name = dayOf(`${id}-01`, { month: 'long', year: 'numeric' });
      return { id, name, count: plural(notes.length, 'Observation'), notes };
    }),
    reportLine: first
      ? {
          before: first.id,
          words: `${lastReport.label} report · ${dayOf(lastReport.endsOn, { month: 'short', day: 'numeric' })}`,
        }
      : null,
  };
}
