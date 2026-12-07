"""A card stays signed in until Log Out: migrations/2026120701_card_session_until_log_out.sql on a database rebuilt from
the repo and proved equal to the baseline (scripts/db-rebuild.mjs --check;
sections/2026-12-07-card-session-until-log-out.md).

    PGPORT=<port> PGDATABASE=<db> python3 card_session_until_log_out.py              every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 card_session_until_log_out.py signin ends  or some

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here, taken
back to before the file by its undo when the template already has it. Never against gradebook-prod: a throwaway
PostgreSQL 17 only. The world is quizzes_student.py's: Cece signed in to Science 8 and, on the same device, Socials 9;
Dev, Eli and Bea each on a device of their own; Wes signed in, then withdrawn.

  before   without the file: a new session ends at the next midnight, the answer says so, and a session past its end
           is signed_out.
  apply    every live session loses its end and one past its end keeps it; the column may be null; the header's md5s;
           a second run changes nothing; a patched function changed first stops the file with nothing changed; the
           read-only pre- and post-checks; plain ASCII, no backslash.
  signin   a new session has no end, in the row and in verify_card's and page's answers (expires_at present, null);
           Add Another Card joins a session with no end and keeps it so, and takes the end off one that has one.
  ends     what ends a live session: Done (signed_out after); another card recognised on the device from the start
           screen (the last session deleted); the card reprinted or stopped (card_stopped); the student withdrawn
           (not_found); the student's card deleted with the enrollment (not_found); the card past its last day
           (card_expired). Each of the others on a device stays signed in.
  sweep    card scans delete, about one in fifty, the sessions none of whose cards opens: a session whose only card is
           stopped, or two days past its last day; never a session with one card still working, and never one whose
           card's last day was yesterday (UTC).
  undo     the three functions back at live's md5s; every session with no end given a future end; not null again; a
           page still opens; a second run; the file applies again.
"""
import os, re, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import ok, finish, split, text_of, code_tag, KEY_ID
import student_writing  # gives Db.verify the hashed device token of 2026112401
import quizzes_student as qs
from quizzes_student import S

FILE = '../2026120701_card_session_until_log_out.sql'
UNDO = 'card-session-undo.sql'
PRE = 'card-session-live-precheck.sql'
POST = 'card-session-live-postcheck.sql'
PATCHED = ['student_submit._device_session(text)',
           'student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)',
           'student_submit._card_lookup(text,text,text)']

def md5(d, sig): return d.one('select md5(pg_get_functiondef(to_regprocedure(:s)))', s=sig)
def notnull(d): return d.one("select attnotnull from pg_attribute where attrelid = 'student_submit.device_session'::regclass and attname = 'expires_at'")
def applied(d): return notnull(d) is False
def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def page(w, tok, e): return S(w.d, "student_submit.page(:t, :e, 'ip')", t=tok, e=e)
def err(r): return None if r.get('ok') else r.get('error')
def ends(d): return {str(r[0]): r[1] for r in d.all('select token_hash, expires_at from student_submit.device_session')}
def end_of(d, tok): return d.one('select expires_at from student_submit.device_session where token_hash = :t', t=tok)
def catalog_of(d):
    return d.all("select p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid)) from pg_proc p "
                 "where p.pronamespace = 'student_submit'::regnamespace order by p.oid::regprocedure::text collate \"C\"") + [[notnull(d)]]

def world(tag, with_file=True):
    keep = qs.applied
    qs.applied = lambda d: False
    try:
        w = qs.world('cs_' + tag, with_file=False)
    finally:
        qs.applied = keep
    d = w.d
    d.run('set search_path = public')
    if applied(d):
        r = d.file(UNDO); ok('(setup %s) the template goes back to before the file' % tag, r == 'ok' and not applied(d), r)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def sign_in(w, e, token=None, add=False):
    r = w.d.verify(w.card[e], birthday='2012-05-15', token=token, add=add)
    assert r['ok'], r
    return r

def scen_before():
    w = world('before', with_file=False); d = w.d
    r = sign_in(w, w.dev)
    ok('before: a new session ends at the next midnight', r['expires_at'] is not None and end_of(d, r['session_token']) is not None, r)
    ok('before: the end is ahead, within a day', d.one("select expires_at > now() and expires_at <= now() + interval '1 day' "
                                                        "from student_submit.device_session where token_hash = :t", t=r['session_token']))
    d.run("update student_submit.device_session set expires_at = now() - interval '1 minute' where token_hash = :t", t=r['session_token'])
    ok('before: a session past its end is signed_out', err(page(w, r['session_token'], w.dev)) == 'signed_out')
    d.close()

def scen_apply():
    w = world('apply', with_file=False); d = w.d
    # One session already past its end: the file leaves it for the next card scan.
    d.run("update student_submit.device_session set expires_at = now() - interval '1 minute' where token_hash = :t", t=w.tok[w.eli])
    live_before = d.one('select count(*) from student_submit.device_session where expires_at > now()')
    ok('apply: the world has live sessions', live_before >= 4, live_before)
    r = d.statements(split(text_of(PRE)))
    ok('apply: the pre-check gives only its count rows', [x[0] for x in d.rows] == [
        'count: sessions live now (each loses its end)', 'count: sessions past their end (left for the next card scan)',
        'count: sessions the sweep would delete (no card in them opens)'] and d.rows[0][1] == str(live_before), d.rows)
    # A guard: a patched function changed first stops the file, and nothing changes.
    d.run("create or replace function student_submit._device_session(p_token text) returns student_submit.device_session "
          "language sql stable security definer set search_path to 'public', 'student_submit', 'pg_temp' as $f$ "
          "select d.* from device_session d where d.token_hash = p_token and d.expires_at > now(); $f$")
    cat = catalog_of(d)
    r = d.file(FILE)
    ok('apply: a changed function stops the file', r.startswith('STOPPED') and 'is not the definition' in r, r)
    ok('apply: ... and nothing changed', catalog_of(d) == cat and notnull(d) is True)
    d.close()

    w = world('apply2', with_file=False); d = w.d
    d.run("update student_submit.device_session set expires_at = now() - interval '1 minute' where token_hash = :t", t=w.tok[w.eli])
    before = {sig: md5(d, sig) for sig in PATCHED}
    ok('apply: live has the md5s the file was written against', [before[s] for s in PATCHED] == [x[1] for x in listed(text_of(FILE), 'replaces')], before)
    others = [x for x in catalog_of(d) if x[0] not in PATCHED]
    n_rows = d.one('select count(*) from student_submit.device_session')
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    ok('apply: the three functions are at the header\'s md5s', [md5(d, s) for s in PATCHED] == [x[1] for x in listed(text_of(FILE), 'after')])
    ok('apply: no other student_submit function changed', [x for x in catalog_of(d) if x[0] not in PATCHED][:-1] == others[:-1])
    ok('apply: expires_at may be null', notnull(d) is False)
    ok('apply: no session was deleted', d.one('select count(*) from student_submit.device_session') == n_rows)
    ok('apply: every live session lost its end', d.one('select count(*) from student_submit.device_session where expires_at is not null and expires_at > now()') == 0)
    ok('apply: the session past its end kept it', end_of(d, w.tok[w.eli]) is not None)
    ok('apply: Cece, signed in before, still opens both classes', err(page(w, w.tok[w.cece], w.cece)) is None and err(page(w, w.tok[w.cece2], w.cece2)) is None)
    ok('apply: Eli, past his end, is still signed_out', err(page(w, w.tok[w.eli], w.eli)) == 'signed_out')
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and [md5(d, s) for s in PATCHED] == [x[1] for x in listed(text_of(FILE), 'after')], r)
    d.statements(split(text_of(POST)))
    ok('apply: the post-check is all ok', d.rows and all(x[1] == 'ok' for x in d.rows), d.rows)
    ok('apply: the undo, pre- and post-check carry the same md5s',
       [x[:2] for x in listed(text_of(PRE), 'precheck')[:3]] == [x[:2] for x in listed(text_of(FILE), 'replaces')] and
       [x[1] for x in listed(text_of(POST), 'postcheck')] == [x[1] for x in listed(text_of(FILE), 'after')] and
       [(x[0], x[1], x[2]) for x in listed(text_of(UNDO), 'undo')] == listed(text_of(FILE), 'replaces'))
    for f in (FILE, UNDO, PRE, POST):
        t = text_of(f)
        ok('apply: %s is plain ASCII with no backslash' % f, all(ord(c) < 128 for c in t) and '\\' not in t)
    d.close()

def scen_signin():
    w = world('signin'); d = w.d
    r = sign_in(w, w.dev)
    ok('signin: verify_card answers expires_at, null', 'expires_at' in r and r['expires_at'] is None, r)
    ok('signin: the row has no end', d.one('select expires_at is null from student_submit.device_session where token_hash = :t', t=r['session_token']))
    p = page(w, r['session_token'], w.dev)
    ok('signin: page answers expires_at, null', p.get('ok') and 'expires_at' in p and p['expires_at'] is None, {k: p.get(k) for k in ('ok', 'error', 'expires_at')})
    # Add Another Card on a device whose session has no end.
    a = sign_in(w, w.cece2, token=w.tok[w.cece], add=True)
    ok('signin: Add Another Card joins the session, which keeps no end', a['session_token'] == w.tok[w.cece] and a['expires_at'] is None and end_of(d, w.tok[w.cece]) is None, a)
    # A session from before the file (with an end) joined by Add Another Card loses its end.
    d.run("update student_submit.device_session set expires_at = now() + interval '3 hours' where token_hash = :t", t=w.tok[w.cece])
    a = sign_in(w, w.cece2, token=w.tok[w.cece], add=True)
    ok('signin: Add Another Card takes the end off a session that had one', a['expires_at'] is None and end_of(d, w.tok[w.cece]) is None, a)
    ok('signin: Cece opens both classes', err(page(w, w.tok[w.cece], w.cece)) is None and err(page(w, w.tok[w.cece], w.cece2)) is None)
    d.close()

def scen_ends():
    w = world('ends'); d = w.d
    others = lambda: {e: err(page(w, w.tok[e], e)) for e in (w.dev, w.eli, w.bea)}
    # Done.
    r = sign_in(w, w.dev); tok = r['session_token']
    S(d, "student_submit.done(:t, 'ip')", t=tok)
    ok('ends: Done deletes the session', end_of(d, tok) is None and d.one('select count(*) from student_submit.device_session where token_hash = :t', t=tok) == 0)
    ok('ends: after Done, page is signed_out', err(page(w, tok, w.dev)) == 'signed_out')
    w.tok[w.dev] = sign_in(w, w.dev)['session_token']
    # Another card recognised on the device, from the start screen.
    r = sign_in(w, w.eli, token=w.tok[w.cece])
    ok('ends: another card on the device signs the last student out', err(page(w, w.tok[w.cece], w.cece)) == 'signed_out'
       and d.one('select count(*) from student_submit.device_session where token_hash = :t', t=w.tok[w.cece]) == 0)
    w.tok[w.eli] = r['session_token']
    ok('ends: everyone else stays signed in', others() == {w.dev: None, w.eli: None, w.bea: None}, others())
    # Reprinted: the old card is stopped.
    code, _pw, _row = d.make(w.dev, w.c)
    ok('ends: a reprinted card\'s session is refused (card_stopped)', err(page(w, w.tok[w.dev], w.dev)) == 'card_stopped')
    w.card[w.dev] = code
    w.tok[w.dev] = sign_in(w, w.dev)['session_token']
    ok('ends: the new card signs in', err(page(w, w.tok[w.dev], w.dev)) is None)
    # Stopped by the teacher.
    d.run('update student_card set stopped_at = now() where enrollment_id = :e and stopped_at is null', e=w.dev)
    ok('ends: a stopped card\'s session is refused (card_stopped)', err(page(w, w.tok[w.dev], w.dev)) == 'card_stopped')
    # Withdrawn.
    d.run('update enrollment set withdrawn_at = now() where id = :e', e=w.eli)
    ok('ends: a withdrawn student\'s session is refused (not_found)', err(page(w, w.tok[w.eli], w.eli)) == 'not_found')
    # Past the card's last day.
    d.run("update student_card set works_until = current_date - 2 where enrollment_id = :e and stopped_at is null", e=w.bea)
    ok('ends: a card past its last day is refused (card_expired)', err(page(w, w.tok[w.bea], w.bea)) == 'card_expired')
    # The card deleted (its enrollment deleted): the session's class goes with it.
    t = sign_in(w, w.cece)['session_token']
    d.run('delete from student_card where enrollment_id = :e', e=w.cece)
    ok('ends: a deleted card\'s class is not_found', err(page(w, t, w.cece)) == 'not_found')
    d.close()

def scen_sweep():
    w = world('sweep'); d = w.d
    # Dev's only card stopped; Eli's two days past its last day; Bea's last day yesterday (UTC); Cece's Science 8 card
    # stopped but her Socials 9 card still works, on the same session.
    d.run('update student_card set stopped_at = now() where enrollment_id = any (:e) and stopped_at is null', e=[w.dev, w.cece])
    d.run("update student_card set works_until = (now() at time zone 'UTC')::date - 2 where enrollment_id = :e", e=w.eli)
    d.run("update student_card set works_until = (now() at time zone 'UTC')::date - 1 where enrollment_id = :e", e=w.bea)
    gone = lambda tok: d.one('select count(*) from student_submit.device_session where token_hash = :t', t=tok) == 0
    d.run('select setseed(0.25)')
    n = 0
    while not (gone(w.tok[w.dev]) and gone(w.tok[w.eli])) and n < 1000:
        S(d, "student_submit.card(:h, :k, 'ip-sweep')", h=code_tag(w.card[w.cece2]), k=KEY_ID)
        n += 1
    ok('sweep: a session whose only card is stopped is deleted by a card scan', gone(w.tok[w.dev]), n)
    ok('sweep: a session two days past its card\'s last day is deleted', gone(w.tok[w.eli]), n)
    ok('sweep: it takes more than one scan (one in fifty)', n > 1, n)
    ok('sweep: a session whose card\'s last day was yesterday (UTC) stays', not gone(w.tok[w.bea]))
    ok('sweep: a session with one card still working stays, and opens it', not gone(w.tok[w.cece]) and err(page(w, w.tok[w.cece], w.cece2)) is None)
    d.close()

def scen_undo():
    w = world('undo'); d = w.d
    r = sign_in(w, w.dev)
    ok('undo: (before) a session with no end', end_of(d, r['session_token']) is None)
    u = d.file(UNDO)
    ok('undo: it runs', u == 'ok', u)
    ok('undo: the three functions are at live\'s md5s', [md5(d, s) for s in PATCHED] == [x[1] for x in listed(text_of(FILE), 'replaces')])
    ok('undo: expires_at is not null again', notnull(d) is True)
    ok('undo: every session has an end ahead', d.one('select bool_and(expires_at > now()) from student_submit.device_session'))
    ok('undo: Dev still opens his page', err(page(w, r['session_token'], w.dev)) is None)
    ok('undo: a new session ends at midnight again', sign_in(w, w.eli)['expires_at'] is not None)
    ok('undo: a second run', d.file(UNDO) == 'ok')
    ok('undo: the file applies again', d.file(FILE) == 'ok' and applied(d))
    d.close()

SCENARIOS = {'before': scen_before, 'apply': scen_apply, 'signin': scen_signin, 'ends': scen_ends, 'sweep': scen_sweep, 'undo': scen_undo}

if __name__ == '__main__':
    for name in (sys.argv[1:] or SCENARIOS):
        SCENARIOS[name]()
    finish()
