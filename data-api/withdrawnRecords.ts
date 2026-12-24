// Download Records: a withdrawn student's scores and observations as a CSV. This device's copy when it has one, the
// server's when it doesn't. A score reads the same from both.
import type { BackupFile } from './backup.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { readClassDetails } from './classDetails.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { getAllTags } from '../shared/data-learning-map.ts';
import { pieceTotal } from '../shared/calc.ts';
import { formatScoreLevel, isCompletionScored, isPointsScored } from '../shared/constants.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { _rpcOrNoop } from '../shared/data-server-calls.ts';
import { getWithdrawnStudents } from '../shared/data-withdrawn.ts';
import { readWithdrawn } from './enrolment.ts';

const HEAD = ['Record', 'Date', 'Assessment', 'Competency or Criterion', 'Score', 'Status or Type', 'Comment or Text'];
type Line = readonly string[];
const dayOf = (value: unknown): string => textOf(value).slice(0, 10);

/** "8 / 10", "Complete" or "3+". */
function scoreText(mode: string, value: unknown, total: unknown, mod: unknown): string {
  const score = numberOf(value);
  if (score === null) return '';
  if (mode === 'complete') return score > 0 ? 'Complete' : 'Incomplete';
  if (mode === 'points') return `${score} / ${textOf(total)}`;
  return formatScoreLevel(score, mod) || String(score);
}

function linesHere(classId: ClassId, id: string, records: Fields): readonly Line[] {
  const byId = (rows: unknown) => new Map(listOf(rows).map(row => [textOf(fieldsOf(row)['id']), row]));
  const [pieces, tags] = [byId(getAssessments(classId)), byId(getAllTags(classId))];
  const statuses = fieldsOf(records['statuses']);
  const scores = listOf(records['scores']).map(row => {
    const score = fieldsOf(row);
    const pieceId = textOf(score['assessmentId']);
    const raw = pieces.get(pieceId);
    const piece = fieldsOf(raw);
    const mode = textOf(piece['scoreMode'] ?? piece['score_mode']) || 'proficiency';
    const total: unknown = score['outOf'] ?? (raw ? pieceTotal(piece) : null);
    return [
      'Score',
      textOf(score['date'] ?? piece['dueDate'] ?? piece['date']),
      textOf(piece['title']),
      textOf(fieldsOf(tags.get(textOf(score['tagId'])))['label']),
      scoreText(mode, score['score'], total, score['mod']),
      textOf(statuses[`${id}:${pieceId}`]),
      textOf(score['comment']),
    ];
  });
  return [...scores, ...listOf(records['observations']).map(observation)];
}

function observation(row: unknown): Line {
  const { date, created, sentiment, text, body } = fieldsOf(row);
  return ['Observation', dayOf(date) || dayOf(created), '', '', '', textOf(sentiment), textOf(text) || textOf(body)];
}

/** The server names a piece by its title only, so what its dropped questions were worth is known when one points piece
    of the class has that title. */
function outOf(classId: ClassId, row: Fields): unknown {
  if (row['out_of']) return row['out_of'];
  const pieces = listOf(getAssessments(classId)).map(fieldsOf);
  const same = pieces.filter(
    each => each['title'] === row['assessment'] && isPointsScored(each) && !isCompletionScored(each),
  );
  const dropped = same.length === 1 ? numberOf(same[0]?.['quizDroppedPoints']) : 0;
  const [scoreMode, maxPoints] = [textOf(row['score_mode']), numberOf(row['max_points'])];
  return pieceTotal({ scoreMode, maxPoints, quizDroppedPoints: dropped });
}

function linesSent(classId: ClassId, data: Fields): readonly Line[] {
  const rows = (name: string) => listOf(data[name]).map(fieldsOf);
  const said = (kind: string, row: Fields, about: unknown, score: string, status: unknown): Line => [
    kind,
    dayOf(row['date']),
    textOf(row['assessment']),
    textOf(about),
    score,
    textOf(status),
    textOf(row['comment']),
  ];
  const level = (row: Fields) => scoreText('proficiency', row['value'], null, row['modifier']);
  return [
    ...rows('scores').map(row => {
      const mode = textOf(row['score_mode']) || 'proficiency';
      return said('Score', row, '', scoreText(mode, row['value'], outOf(classId, row), row['modifier']), row['status']);
    }),
    ...rows('tag_scores').map(row => said('Competency Score', row, row['competency'], level(row), '')),
    ...rows('rubric_scores').map(row => said('Rubric Score', row, row['criterion'], level(row), '')),
    ...rows('observations').map(observation),
  ];
}

const cell = (text: string): string => `"${text.replaceAll('"', '""')}"`;

/** Null when the server had to be asked and gave no answer. The mark at its start tells Excel how accents are kept. */
export async function withdrawnRecords(classId: ClassId, studentId: StudentId): Promise<BackupFile | null> {
  const entry = listOf(getWithdrawnStudents(classId))
    .map(fieldsOf)
    .find(({ student }) => fieldsOf(student)['id'] === studentId);
  const name = readWithdrawn(classId).find(({ id }) => id === studentId)?.name;
  if (!entry || name === undefined) return null;
  const records = fieldsOf(entry['records']);
  const isHere = listOf(records['scores']).length > 0 || listOf(records['observations']).length > 0;
  const ask: unknown = isHere
    ? null
    : await _rpcOrNoop('get_withdrawn_student_records', { p_enrollment_id: studentId });
  const { data, error } = fieldsOf(ask);
  if (ask && (error || !data)) return null;
  const lines = ask ? linesSent(classId, fieldsOf(data)) : linesHere(classId, studentId, records);
  const className = readClassDetails(classId)?.name || 'class';
  return {
    name: `${`${name}_${className}`.replaceAll(/[^\w-]+/g, '_')}_records.csv`,
    text: `\uFEFF${[HEAD, ...lines].map(line => line.map(cell).join(',')).join('\n')}`,
  };
}
