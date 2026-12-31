# Bringing FullVision Back

What to do when something is lost. Every step that touches the live database (`gradebook-prod`) needs Colin's yes at that moment, and most need his sign-ins: Supabase, Netlify, GitHub.

## What Is Kept

| What                                                                                     | Copies                                                   | If it is lost                                           |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------- |
| The database, with teachers' sign-ins, the jobs and Vault                                | Supabase makes one a day and keeps 7. Nothing in between | Up to a day of work goes                                |
| **Stored files** (students' photos, recordings, handouts)                                | **None**                                                 | They are gone. A database backup holds only their names |
| The site, the edge functions' code, the database's shape                                 | GitHub; Netlify keeps past deploys                       | Built again                                             |
| The edge functions' secrets, Supabase's sign-in settings, Netlify's settings, the domain | Not in the repo                                          | Only Colin can set them again                           |
| A teacher's Class Backup file                                                            | Where they saved it                                      | No bulletins, quizzes, photos or reflections in it      |

**`STUDENT_CARD_KEY` matters most of the secrets.** Without it no printed card works, and every student needs a new one. Whether Colin has it written down somewhere safe is not recorded here.

## One Class

1. **Deleted within 30 days:** it is all still there. Put it back, in Supabase's SQL editor, with the class's id in the three places:

   ```sql
   begin;
   select set_config('request.jwt.claims', json_build_object('sub', teacher_id, 'role', 'authenticated')::text, true)
     from fv.class_adult where class_id = 'CLASS' and role = 'owner';
   set local role authenticated;
   select public.exchange(gen_random_uuid(), 'CLASS', null, jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'age', 0,
     'edits', jsonb_build_array(jsonb_build_object('thing', 'class', 'id', 'CLASS', 'part', 'here', 'put', true)))))->'outcomes';
   commit;
   ```

   It must answer `"is": "done"`. Work or a rubric deleted within 30 days: the teacher restores it in Recently Deleted.

2. **The teacher has a backup file:** Restore Class from Backup, in the class list. It makes a new class.
3. **Deleted for good in the last 7 days:** make a copy of the database (below), then `FROM=<the copy> TO=<live> node scripts/class-from-copy.mjs <class id>`. Every row comes back, and nobody else's is touched. Then do step 1, or the next night deletes it again. Its files don't come back: they went within ten minutes.

## The Database

**Make a copy first; it changes nothing on live.** Supabase › Database › Backups › Restore to a New Project. It costs money, shown before you agree, until the copy is deleted. The copy's jobs start by themselves, so at once, on the copy: `select cron.alter_job(jobid, active := false) from cron.job;`. Look there for what is missing, bring back only that, then delete the copy.

**Restore over live** only when most of it is ruined. The site is down meanwhile, and every teacher loses what was saved since that backup. Afterwards:

1. Give the logins `fv_student_submit`, `fv_teacher_cards`, `fv_badge_push` and `fv_schema_reader` new passwords. A daily backup holds none, so no student can open a page until then. Put them in the secrets `STUDENT_SUBMIT_DB_URL`, `TEACHER_CARDS_DB_URL` and `BADGE_PUSH_DB_URL`, and in GitHub's `FV_SCHEMA_READER_URL`.
2. Run any file in `database/changes/` made since that backup.
3. Compare with the repo: `scripts/fv-drift.mjs` ([`migrations.md`](migrations.md)). After a dump and a load it names the constraints of `handin` and `recording_part`: PostgreSQL prints two of them with fewer brackets, and they mean the same.

**If the project itself is gone,** the copy has a new address and keys. Change them in Netlify, in `ios/TeacherKit/Sources/TeacherKit/Server.swift` (and give out the app again), and in Vault's `fv_photo_sweep_url`; deploy the edge functions to it, with their secrets; and set up Supabase's sign-in settings again.

## The Site

- **A bad release:** Netlify › Deploys › the last good one › Publish Deploy. It builds nothing.
- **From nothing:** a new Netlify site on this repository's `production` branch, with `SUPABASE_URL` and `SUPABASE_KEY` set, then the domain. `netlify.toml` has the rest.

## The Edge Functions

Deploy from a checkout of the live commit ([`migrations.md`](migrations.md), "Edge functions"). A new project needs the secrets too: `Deno.env.get` in `supabase/functions/` names each one.

## What Was Rehearsed

On December 31 2026, on throwaway databases with made-up classes:

- **Done:** an empty database built from the repo, the same as live. A dump and a load, with every row the same. A deleted class put back with the SQL above. A class deleted for good brought back from a copy and marked in (`database/tests/class-from-copy.test.mjs`). The site built from a fresh clone.
- **Never done:** a restore of a real Supabase backup, onto a new project or over live; new passwords for the logins; deploying to a new project; a new Netlify site or going back to an old deploy. What this page says of those comes from Supabase's and Netlify's guides.
