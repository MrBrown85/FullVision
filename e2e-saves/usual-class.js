// The account opens the class last opened, so a test that opens one of its own gives the next test the usual one back.
import { ask, quoted } from './local-database.js';

export const openUsualNext = ({ course }) =>
  ask(`update fv.preference set put = to_jsonb(${quoted(course)}::text) where key = 'open_class'`);

/** `database`, for a spec whose tests open classes of their own: test.extend({ database: usualAfter }). */
export const usualAfter = async ({ database }, use) => {
  await use(database);
  await openUsualNext(database);
};
