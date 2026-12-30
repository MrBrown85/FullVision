-- Takes the new database out again and leaves today's as it was. Everything in it goes, so only before anyone uses it. The two
-- storage folders stay: "student-takes" is today's, and "work" can only be emptied by hand.
begin;
drop policy work_put on storage.objects;
drop policy work_put_again on storage.objects;
drop policy work_read on storage.objects;
drop function public.bulletin_readers, public.cards_were_printed, public.class_cards, public.exchange, public.files_arrived,
    public.may_put_file, public.may_read_file, public.me, public.my_classes, public.printed_pages, public.starter_uses, public.unlock_cards;
drop function if exists public.photos_going;
drop function if exists public.move_files_back, public.move_files_left, public.move_files_came, public.move_read;
drop schema student_new cascade;
drop schema if exists fv_move cascade;
drop schema fv cascade;
commit;
