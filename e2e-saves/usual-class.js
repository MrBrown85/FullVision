// The account opens the class last opened, so a test that opens one of its own gives the next test the usual one back.
import { ask, quoted } from './local-database.js';
import { IS_NEW } from './where.js';

export const openUsualNext = ({ course }) =>
  ask(
    IS_NEW
      ? `update fv.preference set put = to_jsonb(${quoted(course)}::text) where key = 'open_class'`
      : `update public.teacher_preference set active_course_id = ${quoted(course)}`,
  );

/** `database`, for a spec whose tests open classes of their own: test.extend({ database: usualAfter }). */
export const usualAfter = async ({ database }, use) => {
  await use(database);
  await openUsualNext(database);
};
