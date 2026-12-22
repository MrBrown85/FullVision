-- local_db.copy_teacher(from, to): copies teacher 0 (first-teacher.sql) once for each number from..to, every table,
-- with ids of its own. An id becomes the md5 of itself and the copy's number, so links between rows hold.
-- Triggers and foreign key checks are off while it copies; local_db.broken_links() checks the links afterwards.

create schema if not exists local_db;

-- Teacher 0's rows, set aside once, so a copy never copies a copy.
create or replace function local_db.keep_first() returns void
language plpgsql
as $$
declare t record;
begin
    for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
                and c.relname not like 'fv\_%' loop
        execute format('create table local_db.%I as table public.%I', t.relname, t.relname);
        if not exists (select from pg_attribute where attrelid = format('local_db.%I', t.relname)::regclass) then
            continue;
        end if;
        execute format('analyze local_db.%I', t.relname);
    end loop;
end;
$$;

-- The same change for ids written inside text or JSON (grade_return.working_copy, mark_change.part).
create or replace function local_db.ids_in(p_text text, p_no int) returns text
language sql immutable parallel safe
as $$
    select case when p_text !~ '[0-9a-f]{8}-' then p_text else (
        select string_agg(case when w ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then (md5(w || p_no)::uuid)::text
                               else w end, '' order by i)
          from regexp_split_to_table(regexp_replace(p_text,
               '([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})', E'\x01\\1\x01', 'g'), E'\x01') with ordinality s(w, i)) end;
$$;

create or replace function local_db.copy_teacher(p_from int, p_to int) returns void
language plpgsql
as $$
declare t record; cols text; vals text;
begin
    set local session_replication_role = replica;
    execute 'insert into auth.users (id, email)
             select md5(u.id::text || n)::uuid, ''teacher'' || n || ''@example.test''
               from auth.users u, generate_series($1, $2) n where u.email = ''teacher0@example.test''' using p_from, p_to;
    for t in select c.oid, c.relname from pg_class c where c.relnamespace = 'local_db'::regnamespace and c.relkind = 'r'
                and c.reltuples > 0 loop
        select string_agg(quote_ident(attname), ', ' order by attnum),
               string_agg(case when t.relname = 'teacher' and attname = 'email' then '''teacher'' || n || ''@example.test'''
                               when t.relname = 'teacher' and attname = 'display_name' then '''Teacher '' || n'
                               when (t.relname, attname) in (('grade_return', 'working_copy'), ('mark_change', 'part')) then
                                   format('local_db.ids_in(r.%I::text, n)::%s', attname, format_type(atttypid, null))
                               when atttypid = 'uuid'::regtype then format('md5(r.%I::text || n)::uuid', attname)
                               when atttypid = 'uuid[]'::regtype then
                                   format('(select array_agg(md5(x::text || n)::uuid) from unnest(r.%I) x)', attname)
                               else format('r.%I', attname) end, ', ' order by attnum)
          into cols, vals
          from pg_attribute where attrelid = t.oid and attnum > 0 and not attisdropped;
        execute format('insert into public.%I (%s) overriding system value select %s from generate_series($1, $2) n, local_db.%I r',
                       t.relname, cols, vals, t.relname) using p_from, p_to;
    end loop;
end;
$$;

-- Every foreign key in public whose rows point at nothing. Empty when the copy is sound.
create or replace function local_db.broken_links() returns table (link text, bad bigint)
language plpgsql
as $$
declare k record;
begin
    for k in select conname, conrelid::regclass as child, confrelid::regclass as parent,
                    (select string_agg(format('p.%I = c.%I', pa.attname, ca.attname), ' and ')
                       from unnest(conkey, confkey) as x(ck, pk)
                       join pg_attribute ca on ca.attrelid = conrelid and ca.attnum = x.ck
                       join pg_attribute pa on pa.attrelid = confrelid and pa.attnum = x.pk) as same,
                    (select string_agg(format('c.%I is not null', attname), ' and ')
                       from pg_attribute where attrelid = conrelid and attnum = any (conkey)) as there
               from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace loop
        execute format('select count(*) from %s c where %s and not exists (select from %s p where %s)',
                       k.child, k.there, k.parent, k.same) into bad;
        if bad > 0 then link := k.child || '.' || k.conname; return next; end if;
    end loop;
end;
$$;
