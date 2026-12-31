// Is the live database what database/ says? Fails naming each table, function and job that differs. Live may be some changes
// behind (database/changes/): those are named, and it passes. It asks live one read-only question (database/shape.sql), so it
// needs PostgreSQL 17's programs here (PG_BIN or Postgres.app) to make the files' database.
//   DATABASE_URL=postgresql://… node scripts/fv-drift.mjs   as fv_schema_reader, which may not read the scheduled jobs
//   node scripts/fv-drift.mjs answer.txt                    an answer someone got by running database/shape.sql on live
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CHANGES, differences, makeLive, shape, SHAPE, undo } from '../database/changes.mjs';

const [file] = process.argv.slice(2);
const url = process.env.DATABASE_URL;
if (!file && !url) throw new Error('Give a file with the answer, or DATABASE_URL.');
const live = file
  ? readFileSync(file, 'utf8')
  : execFileSync('psql', [String(url), '-XqAt', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
      input: SHAPE,
      encoding: 'utf8',
    });

const stop = await makeLive();
try {
  const odd = differences(await shape(), live);
  const waiting = [];
  let left = odd;
  for (const change of CHANGES.toReversed()) {
    if (!left.length) break;
    await undo(change);
    waiting.unshift(change);
    left = differences(await shape(), live);
  }
  if (left.length) {
    console.error(`The live database is not what database/ says:\n  ${odd.join('\n  ')}`);
    process.exitCode = 1;
  } else console.log('The live database is what database/ says.');
  if (!left.length && waiting.length) console.log(`::warning::Not run on live yet: ${waiting.join(', ')}`);
  if (live.includes('jobs: not-read'))
    console.log('The scheduled jobs were not compared: this login may not read them.');
} finally {
  stop();
}
