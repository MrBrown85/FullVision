/**
 * Sweep's four types each light in their own colour when picked, as their tags
 * do. A picked Growth had no rule, and observe.css's resting grey won over the
 * plain lit style, so it looked unpicked (Colin, Dec 6 2026: "button colour
 * doesn't work").
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('teacher-mobile/styles.css', 'utf8');

describe('Sweep: a picked type is lit', () => {
  for (const type of ['strength', 'growth', 'concern', 'note']) {
    it(type + ' has its own lit colour and background', () => {
      const at = css.indexOf(".m-sweep-type.m-selected[data-sentiment='" + type + "'] {");
      expect(at, type + ' has a lit rule').toBeGreaterThan(0);
      const body = css.slice(at, css.indexOf('}', at));
      expect(body).toMatch(/\bbackground:/);
      expect(body).toMatch(/\bcolor:/);
    });
  }
});
