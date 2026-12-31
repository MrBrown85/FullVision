/** On a report card: the name as it prints (printedStudentName), and the overall level from its parts (rollUpSectionLevels). */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('report-card-name', () => {
  /**
   * The name at the top of a report card (the Letterhead block) and a printed
   * rubric: the preferred name or the first name, always with the last name
   * (printedStudentName in shared/data.ts).
   */

  const NORA = { id: 'st-nora', firstName: 'Eleanor', preferred: 'Nora', lastName: 'Kim' };

  describe('printed student name', () => {
    it('is the preferred name, or the first name, then the last name', () => {
      expect(printedStudentName(NORA, 'preferred')).toBe('Nora Kim');
      expect(printedStudentName(NORA, 'first')).toBe('Eleanor Kim');
      expect(printedStudentName(NORA)).toBe('Nora Kim');
    });

    it('falls back to the first name when there is no preferred name', () => {
      expect(printedStudentName({ firstName: 'Alan', lastName: 'Turing' }, 'preferred')).toBe('Alan Turing');
    });
  });
});
