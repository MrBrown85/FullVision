/**
 * Coming Up (teacher/dash-coming-up.js): the next assignments not yet due,
 * as rows (Send Work off) and cards (Send Work on).
 */
import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';

const CID = 'coming';
const day = n => {
  const d = new Date(courseToday(CID) + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

beforeEach(() => {
  COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency' };
  _cache.students[CID] = [{ id: 's1', firstName: 'Ava', lastName: 'Chan' }];
  _cache.assessments[CID] = [
    { id: 'a1', title: 'Late One', dueDate: day(9) },
    { id: 'a2', title: 'Soon', dueDate: day(2) },
    { id: 'a3', title: 'Past', dueDate: day(-3) },
    { id: 'a4', title: 'No Date' },
    { id: 'a5', title: 'Today', dueDate: day(0) },
    { id: 'a6', title: 'Fourth', dueDate: day(20) },
  ];
});

describe('the rows', () => {
  it('are the next pieces due from today, nearest first, three at most', () => {
    expect(DashComingUp.rows(CID).map(r => r.title)).toEqual(['Today', 'Soon', 'Late One']);
  });
  it('open the assignment', () => {
    expect(DashComingUp.rows(CID)[0].href).toBe('/assignments?course=coming&open=a5');
  });
  it('draw the title and the due date, escaped', () => {
    _cache.assessments[CID][4].title = '<b>x</b>';
    const html = DashComingUp.rowsHtml(DashComingUp.rows(CID));
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).toContain('Due ');
  });
  it('draw nothing with none due', () => {
    expect(DashComingUp.rowsHtml([])).toBe('');
  });
});

describe('the day text', () => {
  it('is weekday, month and day', () => {
    expect(DashComingUp.dayText('2026-12-04')).toBe('Fri, Dec 4');
    expect(DashComingUp.dayText('')).toBe('');
  });
});
