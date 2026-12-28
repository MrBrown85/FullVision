// What the servers are told of whoever has just signed in, before their classes open. An account set to be deleted is still
// today's server's to know (public.teacher), so it is asked first, as today.
import { welcome as todays } from '../data-api/welcome.ts';
import { meet, savedTeacher } from './session.ts';

export const welcome: typeof todays = async (...asks) => {
  if (!(await todays(...asks))) return false;
  await meet(savedTeacher()?.name ?? '');
  return true;
};
