-- What a phone or computer a student opened their page on is let in by: a token of its own, kept here only as its hash. It
-- lasts until Log Out, or until none of its cards opens any more.
create table fv.student_session (
    id         uuid        primary key,
    token_hash text        not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
    started_at timestamptz not null default now()
);

-- The classes opened in it, each by its own card.
create table fv.student_session_place (
    session_id uuid        not null references fv.student_session (id) on delete cascade,
    student_id uuid        not null references fv.student (id) on delete cascade,
    card_id    uuid        not null references fv.card (id) on delete cascade,
    added_at   timestamptz not null default clock_timestamp(),
    primary key (session_id, student_id)
);
create index student_session_place_by_student on fv.student_session_place (student_id);
create index student_session_place_by_card on fv.student_session_place (card_id);

-- Codes that were no card's, by the hash of the address they came from: too many from one, and it waits.
create table fv.card_guess (
    address text        not null,
    at      timestamptz not null default now()
);
create index card_guess_by_address on fv.card_guess (address, at);
create index card_guess_by_time on fv.card_guess (at);

-- What each card has sent in the last day, so no card can flood a class. kind: 'send', 'finish', 'quiz' and so on.
create table fv.card_use (
    card_id uuid        not null references fv.card (id) on delete cascade,
    kind    text        not null,
    at      timestamptz not null default now()
);
create index card_use_by_card on fv.card_use (card_id, kind, at);
create index card_use_by_time on fv.card_use (at);
