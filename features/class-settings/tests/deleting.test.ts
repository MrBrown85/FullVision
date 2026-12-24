import { expect, it } from 'vitest';
import { askDeleteClass, askDeleteStudent } from '../model/deleting.ts';

it('asks in today’s words, and says when photos go too (P16, P17, E8-E10)', () => {
  expect(askDeleteClass('Science 8', false)).toEqual({
    title: 'Delete Class',
    words: [
      'Permanently delete Science 8 with all its students, assessments, and scores? It disappears now and is erased for good after 30 days.',
    ],
    yes: 'Delete Class',
  });
  expect(askDeleteClass('Science 8', true).words[0]).toBe(
    'Permanently delete Science 8 with all its students, assessments, scores and photos of student work? It disappears now and is erased for good after 30 days. Deleted photos can’t come back.',
  );
  const asked = askDeleteStudent('Rowan Fairweather', 'Science 8', true);
  expect(asked.words).toBe(
    'Their scores, observations, goals, reflections, reports and photos of their work in this class are deleted. This cannot be undone.',
  );
  expect(asked.keep).toContain('Photos of their work are not in this file.');
  expect(askDeleteStudent('Rowan Fairweather', 'Science 8', false).words).not.toContain('photos');
});
