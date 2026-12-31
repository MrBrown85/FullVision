/**
 * The phone's Students card (docs/status/phone-new-look.md, L5):
 * teacher-mobile/student-card.ts. The student's My Learning: the name (a tap
 * for every student), the level in words with four bars, + Observe and
 * Profile, To Grade and To Return, and the newest pieces with a result. No
 * Not Opened chip or dots (Colin, Nov 27 2026).
 */
import './setup-mobile.js';
import { parseHTML } from 'linkedom';

const CID = 'test';
const originals = {};
const st = { id: 'stu1', firstName: 'Cece', lastName: 'Adams', preferred: '', pronouns: 'she/her', designations: [] };
const piece = (id, title, date, extra) => ({ id, title, date, type: 'summative', tagIds: ['t1'], ...extra });

function mock(overrides) {
  const mocks = {
    getStudents: () => [st],
    displayName: s => s.firstName + ' ' + s.lastName,
    displayNameFirst: s => s.firstName,
    getAssignedAssessments: () => [
      piece('a1', 'Lab One', '2026-11-01'),
      piece('a2', 'Quiz Two', '2026-11-05', { scoreMode: 'points', maxPoints: 10 }),
      piece('a3', 'Essay Three', '2026-11-09'),
      piece('a4', 'Nothing Yet', '2026-11-12'),
    ],
    samePieceDateOrder: () => 0,
    assessmentCellValue: (cid, sid, a) =>
      ({
        a1: { kind: 'level', value: 3, level: 3, text: 'Proficient', status: null },
        a2: { kind: 'points', value: 8, level: 3, text: '8', status: null },
        a3: { kind: 'status', value: 0, level: 0, text: 'M', status: 'NS' },
        a4: { kind: 'none', value: 0, level: 0, text: '—', status: null },
      })[a.id],
    studentGradeSummary: () => ({ text: '3.1', level: 3 }),
    getOverallProficiency: () => 3.1,
    courseGradeMode: () => 'proficiency',
    getReturnSettings: () => ({ student_page: true }),
    getGradeReturn: (cid, sid, aid) =>
      aid === 'a1'
        ? { returned_at: '2026-11-02T10:00:00Z', seen_at: null }
        : { returned_at: '2026-11-06T10:00:00Z', seen_at: '2026-11-07T10:00:00Z' },
    ...overrides,
  };
  Object.keys(mocks).forEach(fn => {
    if (!(fn in originals)) originals[fn] = globalThis[fn];
    globalThis[fn] = mocks[fn];
  });
  standInsChanged();
}
const doc = html => parseHTML('<!doctype html><html><body>' + html + '</body></html>').document;
const card = () => doc(MStudentCard.render(st, CID));

beforeEach(() => mock({}));
afterEach(() => {
  Object.keys(originals).forEach(fn => {
    if (originals[fn] !== undefined) globalThis[fn] = originals[fn];
    delete originals[fn];
  });
});

describe('the top of the card', () => {
  it('has none of the old widgets', () => {
    const html = MStudentCard.render(st, CID);
    ['m-wdg', 'm-scard-hero', 'm-scard-sec', 'Evidence Coverage', 'View Profile'].forEach(t =>
      expect(html).not.toContain(t),
    );
  });
});

describe('the pieces', () => {
  it('marks nothing as not opened, even where the student page is on', () => {
    const d = card();
    expect(d.querySelector('.m-sc-unopened')).toBeNull();
    expect(d.querySelector('.m-sc-dot')).toBeNull();
    expect(MStudentCard.render(st, CID)).not.toMatch(/Not Opened/);
  });
});

describe('To Grade and To Return', () => {
  it('leaves the box out when there is nothing to grade or return', () => {
    expect(card().querySelector('.m-sc-boxes')).toBeNull();
  });
});
