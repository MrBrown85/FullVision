import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { partNote } from '../model/panel.ts';
import { setRowsOff, switchPart } from '../model/setup.ts';
import { madeSetup } from './made.ts';

const ava = { id: toStudentId('ava'), shortName: 'Ava' };
const KIND = { gradingStyle: 'both', hasStudentPage: false } as const;

it('says what is different for the one student, and for nobody else (R21)', () => {
  const off = switchPart(madeSetup('report-card'), 'legend', false, ava.id);
  expect(partNote(off, 'legend', KIND, ava, null)).toBe('Off for Ava');
  expect(partNote(off, 'legend', KIND, { id: toStudentId('ben'), shortName: 'Ben' }, null)).toBe('');
  const on = switchPart(madeSetup('report-card'), 'progress', true, ava.id);
  expect(partNote(on, 'progress', KIND, ava, ava.id)).toBe('For Ava only');
  expect(partNote(switchPart(on, 'progress', true, null), 'progress', KIND, ava, null)).toBe('');
});

it('counts a row left off by the class and the student once', () => {
  const row = [{ id: 'lab', name: 'lab' }];
  const both = setRowsOff(setRowsOff(madeSetup('grades'), 'assessments', row, null), 'assessments', row, ava.id);
  expect(partNote(both, 'assessments', KIND, ava, null)).toBe('1 assessment left off');
});
