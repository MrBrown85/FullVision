-- The live database's shape, short enough to compare: each thing's name and the start of the md5 of what defines it. Reads
-- the catalogs only, changes nothing, and prints no row of a table but the scheduled jobs. scripts/fv-drift.mjs compares it with
-- a database made from these files. One statement, so it can be pasted anywhere. Columns count by name, not by place.
-- A name in public is printed bare or whole by who asks, so "public." is taken out where PostgreSQL writes the text.
with ours as (
    select oid, nspname from pg_namespace where nspname in ('fv', 'fv_move', 'student_new')
), rights as (
    -- Who may do what, by name. Nothing granted yet means PostgreSQL's own default.
    select 'c' || c.oid as at, coalesce(c.relacl, acldefault('r', c.relowner)) as acl from pg_class c join ours n on n.oid = c.relnamespace
    union all select 'p' || p.oid, coalesce(p.proacl, acldefault('f', p.proowner)) from pg_proc p
    union all select 'n' || n.oid, coalesce(n.nspacl, acldefault('n', n.nspowner)) from pg_namespace n
), may as (
    select at, string_agg(coalesce(g.rolname, 'anyone') || ' ' || x.privilege_type || case when x.is_grantable then '*' else '' end,
                          ',' order by coalesce(g.rolname, 'anyone') collate "C", x.privilege_type collate "C") as who
      from rights cross join lateral aclexplode(acl) x left join pg_roles g on g.oid = x.grantee group by at
), things (kind, name, says) as (
    select 'schema', n.nspname, concat_ws(' ', pg_get_userbyid(o.nspowner), m.who)
      from ours n join pg_namespace o on o.oid = n.oid left join may m on m.at = 'n' || n.oid
    union all
    select 'table ' || n.nspname, c.relname, concat_ws(E'\n', c.relkind, pg_get_userbyid(c.relowner), c.relrowsecurity, c.relforcerowsecurity, c.reloptions, m.who,
               case when c.relkind in ('v', 'm') then pg_get_viewdef(c.oid) end)
      from pg_class c join ours n on n.oid = c.relnamespace left join may m on m.at = 'c' || c.oid where c.relkind in ('r', 'p', 'v', 'm', 'S')
    union all
    select 'columns ' || n.nspname, c.relname, string_agg(concat_ws(' ', a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity, a.attgenerated,
                                                                  pg_get_expr(d.adbin, d.adrelid), a.attacl), E'\n' order by a.attname collate "C")
      from pg_class c join ours n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum where c.relkind in ('r', 'p', 'v', 'm', 'c') group by n.nspname, c.relname
    union all
    select 'constraints ' || n.nspname, c.relname, string_agg(k.conname || ' ' || pg_get_constraintdef(k.oid) || k.convalidated, E'\n' order by k.conname collate "C")
      from pg_constraint k join pg_class c on c.oid = k.conrelid join ours n on n.oid = c.relnamespace group by n.nspname, c.relname
    union all
    select 'indexes ' || n.nspname, c.relname, string_agg(pg_get_indexdef(i.indexrelid) || i.indisvalid, E'\n' order by pg_get_indexdef(i.indexrelid) collate "C")
      from pg_index i join pg_class c on c.oid = i.indrelid join ours n on n.oid = c.relnamespace group by n.nspname, c.relname
    union all
    -- On our tables, and on any other table when what it runs is ours.
    select 'triggers ' || tn.nspname, c.relname, string_agg(pg_get_triggerdef(t.oid) || t.tgenabled::text, E'\n' order by t.tgname collate "C")
      from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace tn on tn.oid = c.relnamespace join pg_proc p on p.oid = t.tgfoid
     where not t.tgisinternal and (c.relnamespace in (select oid from ours) or p.pronamespace in (select oid from ours)) group by tn.nspname, c.relname
    union all
    select 'policies ' || tn.nspname, c.relname, string_agg(concat_ws(' ', o.polname, o.polcmd, o.polpermissive,
               (select string_agg(coalesce(r.rolname, 'anyone'), ',' order by r.rolname collate "C") from unnest(o.polroles) x left join pg_roles r on r.oid = x),
               replace(concat_ws(' check ', pg_get_expr(o.polqual, o.polrelid), pg_get_expr(o.polwithcheck, o.polrelid)), 'public.', '')), E'\n' order by o.polname collate "C")
      from pg_policy o join pg_class c on c.oid = o.polrelid join pg_namespace tn on tn.oid = c.relnamespace
     where tn.nspname in ('fv', 'fv_move', 'storage') group by tn.nspname, c.relname
    union all
    select 'functions ' || n.nspname, p.proname, string_agg(concat_ws(E'\n', p.prokind, replace(pg_get_function_arguments(p.oid) || ' to ' || coalesce(pg_get_function_result(p.oid), ''), 'public.', ''), l.lanname, p.provolatile,
               p.prosecdef, p.proisstrict, p.proparallel, p.proconfig, pg_get_userbyid(p.proowner), m.who, p.prosrc, pg_get_function_sqlbody(p.oid)), E'\n'
               order by replace(pg_get_function_identity_arguments(p.oid), 'public.', '') collate "C")
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang left join may m on m.at = 'p' || p.oid
     where n.oid in (select oid from ours)
        -- What the app, the page's server and the scheduled jobs call by a name in public.
        or n.nspname = 'public' and p.proname in ('bulletin_readers', 'cards_were_printed', 'class_cards', 'exchange', 'files_arrived', 'may_put_file', 'may_read_file', 'me',
             'move_files_back', 'move_files_came', 'move_files_left', 'move_read', 'my_classes', 'photos_going', 'printed_pages', 'starter_uses', 'unlock_cards',
             'bootstrap_teacher', 'soft_delete_teacher', 'restore_teacher', 'fv_owner_health', 'photo_lifecycle_nightly', 'photo_removal_call', 'fv_retention_cleanup')
     group by n.nspname, p.proname
    union all
    select 'types ' || n.nspname, t.typname, concat_ws(' ', t.typtype, format_type(t.typbasetype, t.typtypmod), (select string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid))
      from pg_type t join ours n on n.oid = t.typnamespace where t.typtype in ('e', 'd', 'r')
    union all
    -- Asked as text, so a login that may not read the jobs gets every other answer. It gets "jobs not-read" in place of them.
    select 'jobs', coalesce(j.job->>'jobname', 'not-read'), concat_ws(' ', j.job->>'schedule', regexp_replace(btrim(j.job->>'command', E' \n;'), '\s+', ' ', 'g'), j.job->>'active')
      from (select 1) one left join lateral (
          select jsonb_array_elements((xpath('/row/all/text()', query_to_xml('select jsonb_agg(to_jsonb(j)) as "all" from cron.job j', true, true, '')))[1]::text::jsonb) as job
           where (select has_schema_privilege(oid, 'usage') from pg_namespace where nspname = 'cron')
             and (select has_table_privilege(c.oid, 'select') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'cron' and c.relname = 'job')
      ) j on true
)
-- Eight to a line: "kind: name=md5 name=md5 ...".
select kind || ': ' || string_agg(name || '=' || left(md5(coalesce(says, '')), 8), ' ' order by name collate "C") as shape
  from (select *, (row_number() over (partition by kind order by name collate "C") - 1) / 8 as line from things) t
 group by kind, line order by kind collate "C", line;
