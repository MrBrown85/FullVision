// What stands round a student's name, in order, and the pages of today's FullVision that open from there.
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Designation, Student } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';

/** low: a low-incidence designation. */
type StudentTagKind = 'plain' | 'low' | 'iep' | 'modified';

export interface StudentTag {
  readonly kind: StudentTagKind;
  /** "G", in bold before the words. '' for none. */
  readonly code: string;
  readonly words: string;
  /** What it says when pointed at, '' for nothing. */
  readonly tip: string;
}

/** "G — Autism Spectrum Disorder · IEP Required". Its own tag beside it says IEP alone. */
const tipOf = ({ code, name, needsIep, isModified }: Designation): string =>
  [`${code} — ${name}`, needsIep && 'IEP Required', isModified && 'Modified Program'].filter(Boolean).join(' · ');

/** Each designation, then IEP and Modified, once each, when any of them asks for it. */
export function tagsOf(designations: readonly Designation[]): readonly StudentTag[] {
  const tags: StudentTag[] = designations.map(each => ({
    kind: each.isLowIncidence ? 'low' : 'plain',
    code: each.code,
    words: each.name,
    tip: tipOf(each),
  }));
  if (designations.some(({ needsIep }) => needsIep)) tags.push({ kind: 'iep', code: '', words: LABELS.iep, tip: '' });
  if (designations.some(({ isModified }) => isModified))
    tags.push({ kind: 'modified', code: '', words: LABELS.modified, tip: '' });
  return tags;
}

export interface StudentFact {
  readonly kind: 'pronouns' | 'number' | 'birthday';
  readonly text: string;
}
const fact = (kind: StudentFact['kind'], text: string): StudentFact => ({ kind, text });

/** The line under the name: those that are set, in order. */
export const factsOf = ({ pronouns, number }: Student, birthday: string): readonly StudentFact[] =>
  [fact('number', number), fact('pronouns', pronouns), fact('birthday', birthday)].filter(({ text }) => text);

/** Write Comments in today's FullVision. */
export const commentsAddress = (classId: ClassId, id: StudentId): string =>
  `/reports?course=${encodeURIComponent(classId)}&tab=questionnaire&student=${encodeURIComponent(id)}`;

/** Their page in today's FullVision, at a tab and an observation when they are given. */
export const pageAddress = (classId: ClassId, id: StudentId, tab = '', observation = ''): string =>
  `/student?course=${encodeURIComponent(classId)}&id=${encodeURIComponent(id)}` +
  (tab && `&tab=${encodeURIComponent(tab)}`) +
  (observation && `&ob=${encodeURIComponent(observation)}`);
