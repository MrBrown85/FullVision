// Download Records: a withdrawn student's scores and observations as a CSV, from what the class keeps of them.
import type { BackupFile } from '../data-api/backup.ts';
import { markKey } from '../layer/change.ts';
import type { Held } from '../layer/change.ts';
import { given, scoreIn } from '../layer/grades/marked.ts';
import { pointsText, stepText } from '../layer/grades/words.ts';
import { amount, isOn, number, text } from '../layer/reads.ts';
import { fieldIn } from '../layer/view.ts';
import { readClassDetails } from './classDetails.ts';
import { onPiece } from './classGrades.ts';
import { readWithdrawn } from './enrolment.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

const HEAD = ['Record', 'Date', 'Assessment', 'Competency or Criterion', 'Score', 'Status or Type', 'Comment or Text'];
const STATUSES = new Map([
  ['missing', 'NS'],
  ['excused', 'EXC'],
  ['late', 'LATE'],
]);
type Line = readonly string[];
interface Piece {
  readonly id: AssessmentId;
  readonly title: string;
  readonly date: string;
  readonly outOf: number;
  readonly scoring: 'levels' | 'points' | 'complete' | 'reading';
}

/** "8 / 10", "Complete" or "3+". '' for one that is no score as the work is scored now. */
function scoreText(held: Held, { outOf, scoring }: Pick<Piece, 'outOf' | 'scoring'>): string {
  const { part, put } = held;
  if (part === 'level') return stepText(given(number(fieldIn(put, 'level')), number(fieldIn(put, 'sign'))).value);
  if (scoring === 'complete') return scoreIn({ scoring }, [held]).score ? 'Complete' : 'Incomplete';
  const points = amount(fieldIn(put, 'points'));
  if (points !== null) return `${pointsText(points)} / ${pointsText(amount(fieldIn(put, 'outOf')) ?? outOf)}`;
  if (scoring === 'points') return '';
  return isOn(fieldIn(put, 'complete')) ? 'Complete' : 'Incomplete';
}

/** The work itself first, with its status and comment, then each competency and rubric row that has a level. */
function linesOn(piece: Piece, parts: readonly Held[], nameOf: (key: string) => string) {
  const { title, date } = piece;
  const levels = parts.filter(({ part, criterion, competency }) => part === 'level' && (criterion ?? competency));
  const own = parts.find(held => (held.part === 'score' || held.part === 'level') && !levels.includes(held));
  const said = (name: string): string => text(parts.find(({ part }) => part === name)?.put);
  const [status, comment] = [STATUSES.get(said('status')) ?? '', said('comment')];
  const score = own ? scoreText(own, piece) : '';
  const whole: Line = ['Score', date, title, '', score, status, comment];
  const line = (held: Held): Line => {
    const kind = held.criterion ? 'Rubric Score' : 'Competency Score';
    return [kind, date, title, nameOf(held.criterion ?? held.competency ?? ''), scoreText(held, piece), '', ''];
  };
  return [...(score || status || comment ? [whole] : []), ...levels.map(line)];
}

function linesFor(classId: ClassId, student: StudentId): readonly Line[] {
  const { changes, observations, rubrics, things, work } = layer();
  const names = new Map([
    ...things.list(classId, 'competency').map(({ id, name }): [string, string] => [id, name]),
    ...rubrics.list(classId).flatMap(({ rows }) => rows.map(({ origin, name }): [string, string] => [origin, name])),
  ]);
  const scores = work.list(classId).flatMap(each => {
    const { id, title } = each;
    const { parts, firstDay } = changes.read(classId, markKey({ student, work: id }));
    const piece = {
      id,
      title,
      scoring: each.scoring,
      date: each.assigned ?? firstDay ?? '',
      outOf: onPiece(classId, id, null, (_grades, { outOf }) => outOf) ?? 0,
    };
    return linesOn(piece, Object.values(parts), key => names.get(key) ?? '');
  });
  const notes = observations
    .list(classId)
    .filter(each => each.student === student)
    .map((each): Line => ['Observation', each.day ?? '', '', '', '', each.type ?? '', each.words]);
  return [...scores, ...notes];
}

const cell = (said: string): string => `"${said.replaceAll('"', '""')}"`;

/** Null when they are not withdrawn from this class. The mark at its start tells Excel how accents are kept. */
export function withdrawnRecords(classId: ClassId, studentId: StudentId): Promise<BackupFile | null> {
  const name = readWithdrawn(classId).find(({ id }) => id === studentId)?.name;
  if (name === undefined) return Promise.resolve(null);
  const className = readClassDetails(classId)?.name || 'class';
  return Promise.resolve({
    name: `${`${name}_${className}`.replaceAll(/[^\w-]+/g, '_')}_records.csv`,
    text: `\uFEFF${[HEAD, ...linesFor(classId, studentId)].map(line => line.map(cell).join(',')).join('\n')}`,
  });
}
