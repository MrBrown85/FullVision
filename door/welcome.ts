// What the servers are told of whoever has just signed in, before their classes open. An account set to be deleted is still
// today's server's to know (public.teacher), so it is asked first, as today.
import '../data-api/layer.ts';
import { promptRestoreAccount } from '../shared/sign-in.ts';
import { meet, savedTeacher } from './session.ts';

/** Opens their account, asking first about one set to be deleted. False when they leave it to be. */
export const welcome: typeof promptRestoreAccount = async (...asks) => {
  if (!(await promptRestoreAccount(...asks))) return false;
  await meet(savedTeacher()?.name ?? '');
  return true;
};
