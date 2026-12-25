import { beforeEach, expect, it, vi } from 'vitest';
import type { AccountRefusal } from '../../../data-api/accountChanges.ts';
import { changeEmail, changeName, changePassword, changeTyped } from '../model/changes.ts';

const server = vi.hoisted((): { refusal: AccountRefusal | null; asked: string[][] } => ({ refusal: null, asked: [] }));
vi.mock('../../../data-api/accountChanges.ts', () => {
  const save = async (...asks: string[]) => {
    server.asked.push(asks);
    return server.refusal;
  };
  return { saveName: save, saveEmail: save, savePassword: save };
});

beforeEach(() => {
  server.refusal = null;
  server.asked = [];
});

it('saves a name without the spaces round it, and asks nothing for an empty one', async () => {
  expect(await changeName(' Ms. Chen ')).toEqual({ news: 'Your name is changed.' });
  expect(await changeName('  ')).toMatchObject({ at: 'name' });
  expect(server.asked).toEqual([['Ms. Chen']]);
});

it('refuses the email they already have and two passwords that differ, before the server is asked', async () => {
  expect(await changeEmail('Chen@school.ca ', 'secret', 'chen@school.ca')).toMatchObject({ at: 'email' });
  expect(await changePassword('one-new', 'another', 'secret')).toMatchObject({ at: 'again' });
  expect(server.asked).toEqual([]);
});

it('says a link was sent, not that the email is changed', async () => {
  expect(await changeEmail(' new@school.ca', 'secret', 'old@school.ca')).toEqual({
    news: 'We sent a link to new@school.ca.',
  });
  expect(server.asked).toEqual([['new@school.ca', 'secret']]);
});

it.each([
  ['wrongPassword', 'current'],
  ['samePassword', 'next'],
  ['weakPassword', 'next'],
  ['noAnswer', undefined],
] as const)('puts a refusal beside its field: %s', async (refusal, at) => {
  server.refusal = refusal;
  const answer = await changePassword('new-one', 'new-one', 'secret');
  expect(answer.at).toBe(at);
  expect(answer.problem).toBeTruthy();
  expect(answer.news).toBeUndefined();
});

it('takes what a Mac form has in it, and answers with every part said', async () => {
  const typed = { name: 'Ms. Chen', email: 'new@school.ca', current: 'secret', next: 'new-one', again: 'new-one' };
  expect(await changeTyped('name', typed, 'old@school.ca')).toEqual({
    news: 'Your name is changed.',
    problem: '',
    at: null,
  });
  await changeTyped('email', typed, 'old@school.ca');
  await changeTyped('password', typed, 'old@school.ca');
  expect(server.asked).toEqual([['Ms. Chen'], ['new@school.ca', 'secret'], ['new-one', 'secret']]);
  expect(await changeTyped('email', typed, 'new@school.ca')).toMatchObject({ news: '', at: 'email' });
});
