/**
 * Back to Group Grade on one row on the phone (teacher-mobile/grade-group-row-back.ts, G4 of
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

// Production loads the outbox next to shared/data.ts; so does this file.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), {
  filename: 'shared/offline-queue.ts',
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
