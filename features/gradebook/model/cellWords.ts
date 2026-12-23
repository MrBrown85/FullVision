// What a cell of the Gradebook says when it is pointed at, and what a screen reader reads out.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import type { Student } from '../../../data-api/students.ts';
import type { CameIn, CellWaiting } from '../../../data-api/waiting.ts';
import { opensWords } from './grader.ts';

function cameInWords({ how, day, what }: CameIn): string {
  if (how === 'paper') return 'Handed in on paper.';
  const sent = how === 'teacher' ? 'Added by you' : 'Sent';
  return `${day ? `${sent} ${day}` : sent} · ${what}.`;
}

/** "Sent Oct 30 · 2 photos. Click to open in the grader." '' when nothing came in and nothing was asked. */
export function cellTip({ asked, cameIn }: CellWaiting): string {
  const parts = [
    ...(asked === null ? [] : [asked ? `Asked you a question ${asked}.` : 'Asked you a question.']),
    ...(cameIn ? [cameInWords(cameIn)] : []),
  ];
  return parts.length ? [...parts, opensWords()].join(' ').trim() : '';
}

function scoreWords(cell: CellShown, assessment: Assessment): string {
  if (cell.kind === 'status') return cell.text === 'M' ? 'Missing' : 'Excused';
  if (cell.kind === 'complete') return cell.text === '✓' ? 'Complete' : 'Incomplete';
  if (cell.kind === 'points') return `${cell.text} out of ${cell.outOf ?? assessment.outOf ?? 100}`;
  if (cell.kind === 'none' || cell.text === '—') return 'no score';
  return cell.word ? `${cell.text}, ${cell.word}` : cell.text;
}

/** "Teddy Okafor, Lab 3: 3.5, Proficient, Late, Draft, not returned yet". */
export function cellSpoken(student: Student, assessment: Assessment, cell: CellShown, waiting: CellWaiting): string {
  const marks = [
    cell.late && cell.kind !== 'status' && 'Late',
    waiting.draft && 'Draft, not returned yet',
    waiting.toGrade && 'sent, not graded',
    waiting.cameIn?.photos && 'has photos',
    waiting.revising && 'returned for revision',
    waiting.asked !== null && 'question waiting',
  ].filter(Boolean);
  return [`${student.name}, ${assessment.title}: ${scoreWords(cell, assessment)}`, ...marks].join(', ');
}
