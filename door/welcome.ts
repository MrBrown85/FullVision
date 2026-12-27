// What the new database is told of whoever has just signed in, before their classes open.
import type { welcome as todays } from '../data-api/welcome.ts';
import { meet, savedTeacher } from './session.ts';

export const welcome: typeof todays = async () => {
  await meet(savedTeacher()?.name ?? '');
  return true;
};
