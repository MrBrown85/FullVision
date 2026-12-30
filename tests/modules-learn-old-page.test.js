/** Tests of the old computer app (teacher/), from tests/modules-learn.test.js. They go with it. */
import { expect, it } from 'vitest';
import { survey } from '../scripts/modules/survey.mjs';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });

it("leaves the desktop's entry to slice 10", () => {
  const desk = memRepo({
    'teacher/app.html':
      '<!doctype html>\n<html><body>\n<script defer src="/teacher/router.ts"></script>\n</body></html>\n',
    'teacher/router.ts': 'var Router = { boot() {} };\nRouter.boot();\n',
  });
  expect(survey(desk, ['teacher'])['teacher/router.ts']).toEqual({
    codes: ['LATER_SLICE'],
    detail: "slice 10 of the plan, the entry points: it boots the desktop's page",
  });
});
