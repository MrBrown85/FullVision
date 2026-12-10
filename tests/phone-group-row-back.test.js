/**
 * Back to Group Grade on one row on the phone (teacher-mobile/grade-group-row-back.js, G4 of
 * docs/plans/graded-for-plan.md, rule 7): it asks exactly when G1's comparison (_groupRowValue against
 * backToGroupOnRowSource's member) says something moves, Went Beyond and ticks included; the question names the
 * piece and each thing that moves; and Undo puts the member's row back on the server too: a comment or Went Beyond
 * note they did not have is sent as cleared (''), not left to a level's save, which sends null ("keep"). The Undo
 * case runs offline through the outbox, which keeps only the newest write to a cell, then reads the server's row
 * as the sent writes leave it.
 */
import { appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';
import { U, seedClass, clearClass, signIn, settle } from './helpers/pin-save-paths.js';

// Production loads the outbox next to shared/data.js; so does this file.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.js')), {
  filename: 'shared/offline-queue.js',
});

const CID = U(1);
const LAB = U(31);
const NOTES = U(41);
const SIM = U(42);
const RUB = U(45);
const T1 = U(51);
const T2 = U(52);
const K1 = U(71);
const [S1, S2, S3] = [101, 102, 103].map(U);
let wasDemo;

function seed(extra) {
  seedClass(CID, {
    students: [S1, S2, S3].map((id, i) => ({ id, firstName: 'Kid' + i, lastName: 'Test' })),
    learningMaps: {
      subjects: [],
      sections: [
        {
          id: U(60),
          name: 'History',
          tags: [
            { id: T1, label: 'Evidence', text: 'Use evidence' },
            { id: T2, label: 'Perspective', text: 'Take a perspective' },
          ],
        },
      ],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    rubrics: [
      {
        id: RUB,
        name: 'Jigsaw',
        criteria: [
          { id: NOTES, name: 'Notes and Highlights', tagIds: [T1], levels: {} },
          { id: SIM, name: 'Simulation', tagIds: [T2], levels: {}, checks: [{ id: K1, text: 'Ran it twice' }] },
        ],
      },
    ],
    assessments: [
      {
        id: LAB,
        title: 'Jigsaw Lab',
        date: '2026-11-03',
        type: 'summative',
        tagIds: [T1, T2],
        collaboration: 'group',
        groups: [[S1, S2, S3]],
        rubricId: RUB,
        eachStudent: [NOTES],
        apart: { [S2]: [SIM] },
        ...extra,
      },
    ],
  });
}
const a = () => getAssessments(CID).find(x => x.id === LAB);
const st = sid => getStudents(CID).find(x => x.id === sid);
const B = () => MGroupRowBack;
// What the question says for Kid1 (S2) going back on Simulation, or null when it would not ask.
function asked() {
  const from = B().source(CID, a(), S2, SIM);
  if (!from) return null;
  return B().sentence(CID, a(), st(S2), SIM, B().held(CID, a(), S2, SIM), B().held(CID, a(), from, SIM));
}

beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
});
afterEach(() => {
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

describe('Back to Group Grade on a row asks when anything would move', () => {
  it('names the row and the piece in the question, or This Assignment with no title', () => {
    seed();
    expect(B().title(CID, a(), SIM)).toBe('Back to Group Grade on Simulation in Jigsaw Lab?');
    expect(B().title(CID, { ...a(), title: '' }, SIM)).toBe('Back to Group Grade on Simulation in This Assignment?');
  });

  it('asks when only a Went Beyond note would be cleared, though the levels match', () => {
    seed();
    Grader.setLevel(CID, S2, LAB, SIM, 3, 0);
    Grader.setWentBeyond(CID, S2, LAB, SIM, 'Built a second model.');
    Grader.setLevel(CID, S1, LAB, SIM, 3, 0);
    expect(asked()).toBe('Kid1’s Went Beyond note on Simulation is cleared, as Group 1 has none.');
  });

  it('asks when only the ticks differ, and names them', () => {
    seed();
    Grader.setLevel(CID, S2, LAB, SIM, 3, 0);
    Grader.setLevel(CID, S1, LAB, SIM, 3, 0);
    Grader.setTick(CID, S1, LAB, K1, true);
    expect(asked()).toBe('Kid1’s ticked boxes on Simulation become Group 1’s.');
  });

  it('with no level on either side, says the group’s comment comes to them', () => {
    seed();
    Grader.setCriterionComment(CID, S1, LAB, SIM, 'Check your units.');
    expect(asked()).toBe('Kid1 takes Group 1’s comment on Simulation.');
  });

  it('names the level, a replaced comment and the ticks together', () => {
    seed();
    Grader.setLevel(CID, S2, LAB, SIM, 2, 0);
    Grader.setCriterionComment(CID, S2, LAB, SIM, 'Mine.');
    Grader.setLevel(CID, S1, LAB, SIM, 3, 0);
    Grader.setCriterionComment(CID, S1, LAB, SIM, 'Ours.');
    Grader.setTick(CID, S1, LAB, K1, true);
    expect(asked()).toBe(
      'Kid1’s Developing on Simulation becomes Group 1’s Proficient. ' +
        'Kid1’s comment there is replaced by Group 1’s. Kid1’s ticked boxes there become Group 1’s.',
    );
  });

  it('does not ask when they hold the same, or the group holds nothing', () => {
    seed();
    expect(asked()).toBe(null);
    Grader.setLevel(CID, S2, LAB, SIM, 3, 0);
    expect(asked()).toBe(null);
    Grader.setLevel(CID, S1, LAB, SIM, 3, 0);
    expect(asked()).toBe(null);
  });
});

describe('what the card reads from G1', () => {
  it('a DIBELS piece is never blocked, as G1 reads it', () => {
    seed({ scoreMode: 'dibels' });
    saveRubrics(CID, []);
    expect(MGroupRows.blocked(CID, a())).toBe(false);
    seed();
    saveRubrics(CID, []);
    expect(MGroupRows.blocked(CID, a())).toBe(true);
  });

  it("the group's row offers no line of one's own for a member apart on it", () => {
    seed();
    const unit = {
      view: { group: { kind: 'group', index: 0, members: [S1, S2, S3] }, members: [S1, S2, S3], linked: [S1, S2, S3] },
    };
    const html = MGroupRows.marks(CID, st(S1), a(), unit, '');
    const doc = parseHTML('<html><body><div id="b">' + html + '</div></body></html>').document;
    const group = doc.querySelector('.m-gr-part:not(.m-gr-member)');
    const lines = [...group.querySelectorAll('.m-crit-own-input')].map(t => t.getAttribute('data-sid'));
    expect(lines).toEqual([S1, S3]);
  });
});

describe('Undo after Back to Group Grade on a row', () => {
  let api;
  const setOnline = on => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on });
  beforeEach(() => {
    window.isDemoMode = () => false;
    api = signIn();
    _supabaseDegraded = false;
    _teacherId = 'teacher-uuid';
    window.v2Queue.clear();
  });
  afterEach(() => {
    setOnline(true);
    window.v2Queue.clear();
    api.signOut();
  });
  // The server's rubric_score row for Kid1 on Simulation as the sent writes leave it: null keeps what is there.
  function serverRow() {
    const row = {};
    api.fake.committed
      .filter(
        c => c.name === 'upsert_rubric_score' && c.params.p_enrollment_id === S2 && c.params.p_criterion_id === SIM,
      )
      .forEach(c => {
        row.value = c.params.p_value;
        if (c.params.p_comment !== null && c.params.p_comment !== undefined) row.comment = c.params.p_comment;
        if (c.params.p_beyond !== null && c.params.p_beyond !== undefined) row.beyond = c.params.p_beyond;
      });
    const ticks = api.fake.committed.filter(c => c.name === 'set_rubric_check' && c.params.p_enrollment_id === S2);
    row.ticked = ticks.length ? ticks[ticks.length - 1].params.p_on : undefined;
    return row;
  }

  it('clears on the server the comment and Went Beyond note they did not have, through the outbox', async () => {
    seed();
    setOnline(true);
    Grader.setLevel(CID, S2, LAB, SIM, 2, 0);
    Grader.setLevel(CID, S1, LAB, SIM, 3, 0);
    Grader.setCriterionComment(CID, S1, LAB, SIM, 'Group note');
    Grader.setWentBeyond(CID, S1, LAB, SIM, 'Group beyond');
    Grader.setTick(CID, S1, LAB, K1, true);
    await window.v2Queue.flush();
    await settle();
    const mine = B().held(CID, a(), S2, SIM);
    expect(Grader.apartOnRow(CID, LAB, S2, SIM, false)).toBe(true);
    await window.v2Queue.flush();
    await settle();
    expect(serverRow()).toEqual({ value: 3, comment: 'Group note', beyond: 'Group beyond', ticked: true });

    // Undo while offline: the writes wait in the outbox, then go together.
    setOnline(false);
    expect(B().restore(CID, LAB, S2, SIM, mine)).toBe(true);
    setOnline(true);
    await window.v2Queue.flush();
    await settle();
    expect(serverRow()).toEqual({ value: 2, comment: '', beyond: '', ticked: false });
    expect(isApartOnRow(CID, a(), S2, SIM)).toBe(true);
    const e = getScores(CID)[S2].find(x => x.assessmentId === LAB && x.tagId === SIM);
    expect([e.score, e.critNote || '', e.critBeyond || '']).toEqual([2, '', '']);
    // The group's own mark is untouched.
    expect(getScores(CID)[S1].find(x => x.assessmentId === LAB && x.tagId === SIM).critNote).toBe('Group note');
  });

  it('follows an id re-keyed while Undo waited, and says false when the piece is gone', () => {
    seed();
    Grader.setLevel(CID, S1, LAB, SIM, 3, 0);
    const mine = B().held(CID, a(), S2, SIM);
    Grader.apartOnRow(CID, LAB, S2, SIM, false);
    const was = _idRekeys[CID];
    _idRekeys[CID] = { ...(was || {}), aLocal123: LAB };
    try {
      expect(B().restore(CID, 'aLocal123', S2, SIM, mine)).toBe(true);
      expect(isApartOnRow(CID, a(), S2, SIM)).toBe(true);
    } finally {
      if (was) _idRekeys[CID] = was;
      else delete _idRekeys[CID];
    }
    expect(B().restore(CID, 'aGone999', S2, SIM, mine)).toBe(false);
  });
});
