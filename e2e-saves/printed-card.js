import { randomUUID } from 'node:crypto';
import { ask, quoted } from './local-database.js';

/** Ben's card, printed with no internet: this computer knows it, and the server doesn't yet. Answers with what the server
    says. */
export async function printCard(page, database) {
  const [id, ben] = [randomUUID(), await database.student('Ben')];
  await ask(`insert into fv.card_key (key_id) values ('abcdef01') on conflict (is_only) do update set key_id = 'abcdef01';
    delete from fv.card where student_id = ${quoted(ben)};
    insert into fv.card (id, class_id, student_id, seq, code_tag, key_id, works_until)
    values (${quoted(id)}, ${quoted(database.course)}, ${quoted(ben)}, 1,
            md5(random()::text) || md5(random()::text), 'abcdef01', current_date + 60)`);
  await page.evaluate(([at, id]) => localStorage.setItem(at, id), [`fv-cards-printed-${database.course}`, id]);
  return () => ask(`select printed_at is not null from fv.card where id = ${quoted(id)}`);
}
