-- bank-offer-and-review-undo.sql: takes migrations/2026121604_bank_offer_and_review.sql out again (Suggested for Your Bank is kept on the server).
-- NOT APPLIED. Only on the owner's OK, and only after the app without the calls is released: an app that calls a
-- missing function shows an error on the sync dot.
--
-- It drops the file's functions and its tables, WITH THE ROWS teachers have saved there since the apply. Each device
-- still holds its own copy of what it sent. Nothing else is touched: the file changed no other table, function or
-- row, so there is no smaller stop to make (no existing save calls these functions).
-- One transaction. Safe to run twice, and on a database that never had the file.
begin;
set local lock_timeout = '5s';
drop function if exists public.set_bank_offer(uuid, text, text, jsonb, uuid, bigint);
drop function if exists public.set_bank_answer(uuid, text, integer, text, uuid, bigint);
drop function if exists public.set_bank_review_status(uuid, text, text, uuid, bigint);
drop function if exists public.list_bank_review(uuid, text);
drop table if exists public.bank_offer;
drop table if exists public.bank_review;
notify pgrst, 'reload schema';
commit;
