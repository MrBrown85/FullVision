-- What Apple asks for when a teacher who used Sign in with Apple goes: the token it gave as they signed in. It opens nothing by
-- itself: Apple takes it only with our key, which the database never has (supabase/functions/apple-sign-in).
create table fv.apple_sign_in (
    teacher_id uuid        not null,  -- their sign-in's id. No key to it, as in fv.teacher
    client     text        not null check (client in ('ca.fullvision.web', 'ca.fullvision.teacher')),  -- where they signed in: the site or the app
    token      text        not null check (length(token) between 1 and 4096),
    kept_at    timestamptz not null default now(),
    primary key (teacher_id, client)
);

-- The ones still to give back to Apple. Whose each was is gone with the account.
create table fv.apple_to_end (
    number   bigint      primary key generated always as identity,
    client   text        not null,
    token    text        not null,
    asked_at timestamptz not null default now()
);
