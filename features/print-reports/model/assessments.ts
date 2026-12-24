// The Assessments part, or Missing Work: a student's pieces in rows, in groups, with the columns the class prints.
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { ReportCard, ReportWork, ReportWorkStatus } from '../../../data-api/reportCard.ts';
import type { AssessmentChoices } from './choices.ts';
import { fullDay, monthDay, monthOf } from './dates.ts';
import { listedWork } from './listed.ts';

type AssessmentColumnKey = 'number' | 'date' | 'title' | 'category' | 'result' | 'score' | 'outOf' | 'percent' | 'note';

interface AssessmentColumn {
  readonly key: AssessmentColumnKey;
  readonly title: string;
}

interface AssessmentRow {
  readonly id: AssessmentId;
  /** Its place in print order, which its feedback card prints too. */
  readonly number: number;
  /** One for each column. */
  readonly cells: readonly string[];
  /** The word for either prints in bold. */
  readonly status: ReportWorkStatus | null;
}

interface AssessmentGroup {
  readonly heading: string;
  /** "40% of grade · Proficient", beside a category's heading. */
  readonly grade: string;
  readonly rows: readonly AssessmentRow[];
}

export interface AssessmentList {
  /** Missing Work, or Assessments. */
  readonly title: string;
  /** On every side it goes on to. */
  readonly continuedTitle: string;
  readonly columns: readonly AssessmentColumn[];
  readonly groups: readonly AssessmentGroup[];
  /** "As of Dec 22, 2026", after "None": Missing Work with nothing in it. */
  readonly noneAsOf: string;
}

interface Pile {
  readonly heading: string;
  readonly grade: string;
  readonly work: readonly ReportWork[];
}

const STATUS = { missing: 'Missing', excused: 'Excused' };

function columnsOf({ gradingStyle }: ReportCard, choices: AssessmentChoices): readonly AssessmentColumn[] {
  const isLetter = gradingStyle === 'letter';
  const isJoined = !isLetter || choices.twoColumns; // "12 / 15" in one column
  const hasCategory = choices.category && !choices.twoColumns && choices.organize !== 'category';
  const hasScore = !isLetter || choices.score;
  const columns: readonly (AssessmentColumn | false)[] = [
    choices.numbers && { key: 'number', title: '#' },
    choices.date && { key: 'date', title: 'Date' },
    { key: 'title', title: 'Assessment' },
    hasCategory && { key: 'category', title: 'Category' },
    hasScore && isJoined && { key: 'result', title: isLetter ? 'Score' : 'Result' },
    hasScore && !isJoined && { key: 'score', title: 'Score' },
    hasScore && !isJoined && { key: 'outOf', title: 'Out Of' },
    gradingStyle !== 'proficiency' && choices.percent && { key: 'percent', title: isLetter ? '%' : 'Percent' },
    { key: 'note', title: '' },
  ];
  return columns.filter(column => column !== false);
}

function pilesOf(card: ReportCard, choices: AssessmentChoices): readonly Pile[] {
  const work = listedWork(card, choices);
  if (choices.organize === 'category') {
    const known = new Set(card.categories.map(({ id }) => id));
    const piles = card.categories.map(({ id, name, weight, grade }) => ({
      heading: name,
      grade: choices.categoryGrades ? [`${weight}% of grade`, grade].filter(Boolean).join(' · ') : '',
      work: work.filter(({ categoryId }) => categoryId === id),
    }));
    const others = work.filter(({ categoryId }) => !categoryId || !known.has(categoryId));
    return [...piles, { heading: 'No Category', grade: '', work: others }];
  }
  if (choices.organize === 'month') {
    const months = [...new Set(work.map(({ day }) => day.slice(0, 7)))];
    return months.map(month => ({
      heading: month ? monthOf(`${month}-01`) : 'Undated',
      grade: '',
      work: work.filter(({ day }) => day.slice(0, 7) === month),
    }));
  }
  return [{ heading: '', grade: '', work }];
}

function cellsOf(piece: ReportWork, category: string, number: number): Readonly<Record<AssessmentColumnKey, string>> {
  const said = piece.status ? STATUS[piece.status] : '';
  return {
    number: String(number),
    date: monthDay(piece.day),
    title: piece.title,
    category,
    result: said || [piece.score, piece.outOf].filter(Boolean).join(' / '),
    score: piece.score,
    outOf: piece.outOf,
    percent: piece.percent,
    note: said || (piece.isLate ? 'Late' : ''),
  };
}

/** Null when there is nothing to list. Missing Work says "None" instead. */
export function assessmentList(card: ReportCard, choices: AssessmentChoices): AssessmentList | null {
  const piles = pilesOf(card, choices).filter(({ work }) => work.length);
  if (!piles.length && !choices.onlyMissing) return null;
  const columns = columnsOf(card, choices);
  const saysResult = columns.some(({ key }) => key === 'result');
  const names = new Map(card.categories.map(({ id, name }) => [id, name]));
  let number = 0;
  const title = choices.onlyMissing ? 'Missing Work' : 'Assessments';
  return {
    title,
    continuedTitle: `${title} (continued)`,
    columns,
    groups: piles.map(({ heading, grade, work }) => ({
      heading,
      grade,
      rows: work.map(piece => {
        number += 1;
        const cells = cellsOf(piece, (piece.categoryId && names.get(piece.categoryId)) ?? '', number);
        // Where the result says Missing or Excused, the note does not say it again.
        const isSaid = saysResult && piece.status !== null;
        return {
          id: piece.id,
          number,
          cells: columns.map(({ key }) => (key === 'note' && isSaid ? '' : cells[key])),
          status: piece.status,
        };
      }),
    })),
    noneAsOf: piles.length ? '' : `As of ${fullDay(card.today)}`,
  };
}
