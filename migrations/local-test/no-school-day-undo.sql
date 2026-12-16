-- no-school-day-undo.sql: takes migrations/2026121602_no_school_day.sql out again (a No School day is kept on the server).
-- NOT APPLIED. Only on the owner's OK, and only after the app without the calls is released: an app that calls a
-- missing function shows an error on the sync dot.
--
-- It drops the file's functions and its table, WITH THE ROWS teachers have saved there since the apply. Each device
-- still holds its own copy of what it sent. Nothing else is touched: the file changed no other table, function or
-- row, so there is no smaller stop to make (no existing save calls these functions).
-- One transaction. Safe to run twice, and on a database that never had the file.
begin;
set local lock_timeout = '5s';
drop function if exists public.set_no_school_day(uuid, date, boolean, uuid[], jsonb, uuid, bigint);
drop function if exists public.list_no_school_days(uuid);
drop table if exists public.no_school_day;
notify pgrst, 'reload schema';
commit;
