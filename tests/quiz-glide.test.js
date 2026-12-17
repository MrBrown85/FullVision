/**
 * The Quiz Creator's glide reads its length from --motion-base (teacher/quiz-glide.ts). shared/tokens.css writes it as
 * 220ms; the Vite build's stylesheet writes the same token as .22s, which read as a bare number was a glide of 0.22 ms.
 */
import { describe, expect, it } from 'vitest';
import { QuizGlide } from '../teacher/quiz-glide.ts';

describe('QuizGlide.msOf: a duration token in milliseconds', () => {
  it('reads milliseconds and seconds, as the source and a built stylesheet write them', () => {
    expect(QuizGlide.msOf('220ms')).toBe(220);
    expect(QuizGlide.msOf('.22s')).toBeCloseTo(220, 6);
    expect(QuizGlide.msOf('0.22s')).toBeCloseTo(220, 6);
    expect(QuizGlide.msOf('1s')).toBe(1000);
    expect(QuizGlide.msOf('150MS')).toBe(150);
  });

  it('gives no length for a token that cannot be read, so the glide keeps its own 220 ms', () => {
    expect(QuizGlide.msOf('') > 0).toBe(false);
    expect(QuizGlide.msOf('none') > 0).toBe(false);
  });
});
