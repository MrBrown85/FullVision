// Tags, starters, students and notes made for a test.
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { toObservationId, toStarterId, toStudentId, toTagId } from '../../../data-api/ids.ts';
import type { Starter, Tag } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';

const madeTag = (id: string, name: string): Tag => ({ id: toTagId(id), name, colour: '' });

export const collaboration = madeTag('collaboration', 'Collaboration');
export const collaborating = madeTag('cc:COL', 'Collaborating');
export const resilience = madeTag('resilience', 'Resilience');
export const respect = madeTag('respect', 'Respect');
export const awareness = madeTag('cc:SOC', 'Social Awareness & Responsibility');
export const TAGS = [collaboration, resilience, respect, collaborating, awareness];

export const madeStarter = (text: string, more: Partial<Starter> = {}): Starter => ({
  id: toStarterId(text),
  text,
  type: null,
  context: null,
  tags: [],
  ...more,
});

export const student: Student = {
  id: toStudentId('zoe'),
  name: 'Zoë St. Pierre',
  shortName: 'Zoë',
  firstName: 'Zoë',
  lastName: 'St. Pierre',
  pronouns: '',
  number: '',
  flagged: false,
  initials: 'ZS',
  colour: '',
  designations: [],
};

export const madeStudent = (shortName: string, lastName: string): Student => ({
  ...student,
  id: toStudentId(shortName),
  name: `${shortName} ${lastName}`,
  shortName,
  firstName: shortName,
  lastName,
});

export const [ana, ben, cy] = [madeStudent('Ana', 'Ruiz'), madeStudent('Ben', 'Lee'), madeStudent('Cy', 'Park')];

let made = 0;
/** About Ana, at noon on October 16, unless it says otherwise. */
export const madeNote = (more: Partial<ClassObservation> = {}): ClassObservation => ({
  id: toObservationId(`note${(made += 1)}`),
  studentId: ana.id,
  text: `Note ${made}`,
  type: null,
  isOpenConcern: false,
  isFromReflection: false,
  context: null,
  tags: [],
  work: null,
  mapLineId: null,
  written: '2026-10-16T19:00:00.000Z',
  day: '2026-10-16',
  time: '12:00 p.m.',
  followUps: [],
  quotedIn: null,
  ...more,
});
