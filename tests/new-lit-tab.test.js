// Which of the rebuilt app's top tabs is lit at an address: app/pages.ts. The browser half is e2e/new-frame-keys.spec.js.
import { expect, test } from 'vitest';
import { tabOf } from '../app/pages.ts';

test.each([
  ['/dashboard', '/dashboard'],
  ['/class-settings', '/dashboard'],
  ['/class-settings/', '/dashboard'],
  ['/student/', '/dashboard'],
  ['/add-work/x', '/assignments'],
  ['/quizzes/q1', '/assignments'],
  ['/assignments/new', '/assignments'],
  ['/observations/starters', '/observations'],
  ['/settings', undefined],
  ['/reports-old', undefined],
])('%s lights %s', (address, tab) => {
  expect(tabOf(address)).toBe(tab);
});
