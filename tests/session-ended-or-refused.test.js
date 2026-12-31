/**
 * A save the server refused is not a sign-in that ended (shared/auth-check.ts). Guards the saves: one taken for
 * the other was sent twice and asked the teacher to sign in for nothing.
 * The answers below are PostgREST's and PostgreSQL's own (the first is run 52600189631's), and the
 * codes are those of docs.postgrest.org's error list and of our functions (PT401).
 */
import { expect, it } from 'vitest';
import { _isSessionExpiredRpcError } from '../shared/auth-check.ts';

const CHECK = 'new row for relation "bulletin" violates check constraint "bulletin_body_check"';
const row = words => ({
  status: 400,
  error: { code: '23514', message: CHECK, details: `Failing row contains (e19523d5, ${words}).`, hint: null },
});
const REFUSED = {
  'an id with 401 in it': row('Refused once e3940a7a-ca9d-43f4-8401-3af7f185ce86'),
  'a time with 401 in it': row('2026-12-29 12:01:40.140133-08'),
  'a teacher’s own "unauthorized"': row('Two unauthorized absences this week'),
  'a teacher’s own "session expired"': row('The lab session time expired'),
  'an id with 401 in it, already there': {
    status: 409,
    error: {
      code: '23505',
      message: 'duplicate key value violates unique constraint "bulletin_pkey"',
      details: 'Key (id)=(e3940a7a-ca9d-43f4-8401-3af7f185ce86) already exists.',
    },
  },
  'an id with 401 in it, not an id at all': {
    status: 400,
    error: { code: '22P02', message: 'invalid input syntax for type uuid: "c401"', details: null },
  },
};
const ENDED = {
  'PostgREST: the token ran out': { status: 401, error: { code: 'PGRST303', message: 'JWT expired', details: null } },
  'PostgREST, before version 13': { status: 401, error: { code: 'PGRST301', message: 'JWT expired', details: null } },
  'PostgREST: no token taken': { status: 401, error: { code: 'PGRST302', message: 'Anonymous access is disabled' } },
  'our functions': { status: 401, error: { code: 'PT401', message: 'not authenticated', details: null } },
  'a visitor, whom no function answers': {
    status: 401,
    error: { code: '42501', message: 'permission denied for function update_student', details: null },
  },
  'the gateway, whose answer is not JSON': { status: 401, error: { message: 'Unauthorized' } },
  'only its words': { error: { message: 'Auth session missing!' } },
};

const isEnded = ({ status, error }) => _isSessionExpiredRpcError(error, status);

it.each(Object.keys(REFUSED))('refused, with %s: not a sign-in that ended', what => {
  expect(isEnded(REFUSED[what])).toBe(false);
});

it('no internet, 401 being where the browser’s own report of it says the code was: not a sign-in that ended', () => {
  const details = 'TypeError: Failed to fetch\n    at https://fullvision.ca/bundle/shared-Dk1.js:1:14012';
  expect(isEnded({ status: 0, error: { code: '', message: 'TypeError: Failed to fetch', details } })).toBe(false);
});

it.each(Object.keys(ENDED))('ended, as said by %s', what => {
  expect(isEnded(ENDED[what])).toBe(true);
});
