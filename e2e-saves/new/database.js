// The new database (database/) in the save tests' throwaway PostgreSQL, asked as the made-up teacher.
import { ask, quoted } from '../local-database.js';
import { TEACHER } from '../where.js';

export { quoted };

export const teacherId = () => ask(`select id from auth.users where email = ${quoted(TEACHER)}`);

export const askAs = (teacher, statement) =>
  ask(`begin;
    select set_config('request.jwt.claims', ${quoted(JSON.stringify({ sub: teacher, role: 'authenticated' }))}, true) \\g /dev/null
    set local role authenticated;
    ${statement};
    commit;`);
