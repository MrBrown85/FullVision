// Prints the SQL that adds the new database beside today's, in schemas of its own (database/filling.mjs): what is shown before
// it goes on the live database, and what is run there. With `move`, the SQL that moves a class (database/move/).
//   node scripts/beside-today.mjs [move] > add-the-new-database.sql
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { besideToday } from '../database/filling.mjs';

const HERE = join(import.meta.dirname, '../database');
const move = () =>
  readdirSync(join(HERE, 'move'))
    .filter(name => name.endsWith('.sql'))
    .sort()
    .map(name => readFileSync(join(HERE, 'move', name), 'utf8'))
    .join('\n');

process.stdout.write(
  `begin;\nset local lock_timeout = '3s';\n${process.argv[2] === 'move' ? move() : besideToday(HERE)}\ncommit;\n`,
);
