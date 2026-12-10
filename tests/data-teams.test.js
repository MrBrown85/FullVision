/**
 * Groups students make, as the teacher sees them (shared/data-teams.js, shared/data-teams-demo.js,
 * shared/team-groups.js; docs/plans/audio-submissions-plan.md, "The teams seam"). Demo Mode's three
 * groups asking on Light Refraction Lab (artboard 71), OK and Say No through the piece's own groups so
 * grading units follow, Change Groups' rules (artboard 58), and the flag off.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'vm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newBankIndex } from './helpers/bc-bank-fixture.js';

const CID = 'sci8';
const AID = 'sci8a21';
let wasDemo;

function seedDemo() {
  window.isDemoMode = () => true;
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
}

const piece = () => getAssessments(CID).find(a => a.id === AID);
const T = () => window.TeamRequests;
const unitsOf = () =>
  groupGradingUnits(
    CID,
    piece(),
    getStudents(CID).map(s => s.id),
  );

beforeAll(() => {
  wasDemo = window.isDemoMode;
  runInThisContext(appSource('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
});

afterAll(() => {
  window.isDemoMode = wasDemo;
  CURRICULUM_INDEX = null;
  localStorage.clear();
});

beforeEach(() => {
  seedDemo();
  localStorage.setItem('fv-build-workTogether', '1');
});

describe('TeamRequests with the flag off', () => {
  it('shows nothing and changes nothing', async () => {
    localStorage.setItem('fv-build-workTogether', '0');
    expect(await T().asking(CID)).toEqual([]);
    expect(T().count(CID, AID)).toBe(0);
    expect(T().madeByStudents(CID, AID)).toEqual([]);
    await expect(T().answer(CID, AID, 'demo-team-1', 'ok')).rejects.toMatchObject({ code: 'off' });
    expect(localStorage.getItem('gb-teams-sci8')).toBe(null);
    expect(piece().collaboration).toBe('pair');
  });
});

describe('TeamRequests in Demo Mode', () => {
  it('three groups ask on Light Refraction Lab, as on artboard 71', async () => {
    const list = await T().asking(CID);
    expect(list).toHaveLength(1);
    expect(list[0].assessmentId).toBe(AID);
    expect(list[0].title).toBe('Light Refraction Lab');
    expect(list[0].groups.map(g => g.members.map(m => m.name))).toEqual([
      ['Priya Kaur', 'Jordan Kim', 'Liam Chen'],
      ['Noor Al-Rashid', 'Sam Blackwood'],
      ['Tessa Ironside', 'Anisa Jama', 'Marcus Lee', 'Jas Gill', 'Ethan Dubois'],
    ]);
    expect(list[0].groups[0].members[0].initials).toBe('PK');
    // Marcus sent a page of the lab before the group was made: it counts as added.
    expect(list[0].groups[2].added).toMatchObject({ photos: 1, writing: false });
    expect(list[0].groups[0].added.photos).toBe(0);
    expect(T().count(CID, AID)).toBe(3);
    expect(T().count(CID)).toBe(3);
  });

  it('a group works while it asks: it is on the piece, graded as one unit, its work shared', async () => {
    await T().asking(CID);
    expect(piece().collaboration).toBe('group');
    // The pair the teacher made stays together, now as a group.
    expect(piece().groups).toContainEqual(['st16', 'st17']);
    expect(piece().groups).toContainEqual(['st9', 'st10', 'st4']);
    expect(getAssessmentStudentWork(CID, AID).group_work).toBe('group');
    const unit = unitsOf().find(u => u.group && u.members.includes('st9'));
    expect(unit.members).toEqual(['st9', 'st10', 'st4']);
    expect(
      T()
        .madeByStudents(CID, AID)
        .map(t => t.state),
    ).toEqual(['asking', 'asking', 'asking']);
  });

  it('OK keeps the group; Say No takes it off the piece', async () => {
    await T().asking(CID);
    await T().answer(CID, AID, 'demo-team-1', 'ok');
    await T().answer(CID, AID, 'demo-team-2', 'no');
    expect(T().count(CID, AID)).toBe(1);
    expect(piece().groups).toContainEqual(['st9', 'st10', 'st4']);
    expect(piece().groups.some(g => g.includes('st2'))).toBe(false);
    expect(unitsOf().find(u => u.sid === 'st2')).toBeTruthy();
    const made = T().madeByStudents(CID, AID);
    expect(made.map(t => [t.id, t.state])).toEqual([
      ['demo-team-1', 'ok'],
      ['demo-team-3', 'asking'],
    ]);
    await expect(T().answer(CID, AID, 'demo-team-2', 'ok')).rejects.toMatchObject({ code: 'answered' });
    await expect(T().answer(CID, AID, 'nope', 'ok')).rejects.toMatchObject({ code: 'not_found' });
    // The teacher answers the group as they saw it: one that asked again since is refused.
    await expect(T().answer(CID, AID, 'demo-team-3', 'ok', '2000-01-01T00:00:00.000Z')).rejects.toMatchObject({
      code: 'changed',
    });
    const seen = (await T().asking(CID))[0].groups[0];
    expect((await T().answer(CID, AID, seen.id, 'ok', seen.askedAt)).state).toBe('ok');
  });

  it('OK All answers every group asking on the piece', async () => {
    await T().asking(CID);
    expect(await T().okAll(CID, AID)).toEqual({ ok: true, count: 3 });
    expect(T().count(CID, AID)).toBe(0);
    expect(await T().asking(CID)).toEqual([]);
  });

  it('Change Groups saves the groups, keeps a graded student where they were, and says what moved', async () => {
    await T().asking(CID);
    // Maya has a draft grade on the lab (seedDemoDrafts) only when the class holds grades; give her one.
    saveScoreComment(CID, 'st19', AID, 'Graded.');
    expect(studentWorkGradingStarted(CID, 'st19', AID)).toBe(true);
    const res = await T().changeGroups(CID, AID, [
      ['st9', 'st10'],
      ['st4', 'st19', 'st11'],
      ['st16', 'st17'],
    ]);
    expect(piece().groups).toEqual([
      ['st9', 'st10'],
      ['st4', 'st11'],
      ['st16', 'st17'],
    ]);
    expect(res.stayed).toEqual([{ id: 'st19' }]);
    const moved = Object.fromEntries(res.moved.map(m => [m.id, [m.from, m.to]]));
    expect(moved.st4).toEqual([1, 1]);
    expect(moved.st11).toEqual([null, 1]);
    expect(moved.st2).toEqual([2, null]);
    expect(moved.st16).toBeUndefined();
    // Groups the teacher changed are theirs now; none stood as the students made them.
    expect(T().madeByStudents(CID, AID)).toEqual([]);
    expect(T().count(CID, AID)).toBe(0);
  });
});

describe('TeamGroups', () => {
  const plan = (before, asked, graded = []) => window.TeamGroups.plan(before, asked, sid => graded.includes(sid));

  it('a graded student who was alone stays alone (artboard 58: Cece)', () => {
    const p = plan([['a', 'b']], [['a', 'b', 'cece']], ['cece']);
    expect(p.groups).toEqual([['a', 'b']]);
    expect(p.stayed).toEqual([{ id: 'cece' }]);
    expect(p.moved).toEqual([]);
  });

  it('a graded student stays with the students they were graded with', () => {
    const p = plan(
      [
        ['a', 'g'],
        ['c', 'd'],
      ],
      [
        ['a', 'x'],
        ['c', 'd', 'g'],
      ],
      ['g'],
    );
    expect(p.groups).toEqual([
      ['a', 'x', 'g'],
      ['c', 'd'],
    ]);
    expect(p.stayed).toEqual([{ id: 'g' }]);
  });

  it('nobody is in two groups; a list of one is Not in a Group', () => {
    const p = plan([], [['a', 'b'], ['b', 'c'], ['d']]);
    expect(p.groups).toEqual([['a', 'b']]);
  });

  it("joins the parts of students who were apart and each started, the group's first student first", () => {
    const started = sid => ['priya', 'jordan', 'noor', 'sam'].includes(sid);
    const joined = window.TeamGroups.joinedParts(
      [['noor', 'sam']],
      [
        ['priya', 'jordan', 'liam'],
        ['noor', 'sam', 'x'],
      ],
      started,
    );
    expect(joined).toEqual([{ group: 0, order: ['priya', 'jordan'] }]);
  });
});
