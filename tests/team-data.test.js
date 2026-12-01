/**
 * Work Together on the student's page: the data seam (s/team-data.js, s/team-data-demo.js;
 * docs/plans/audio-submissions-plan.md, "The teams seam"). Demo Mode's presets as the artboards draw
 * them (59, 69, 70), every refusal, and the flag off. The page runs as a browser loads it.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const AID = 'demo-fair';

let ctx = null;
function page(flagOn = true) {
  ctx = openStudentPage({ store: flagOn ? { 'fv-build-workTogether': '1' } : {} }).ctx;
  return ctx.TeamData;
}

async function refusal(promise) {
  try {
    await promise;
  } catch (e) {
    return e.code;
  }
  return 'resolved';
}

describe('TeamData with the flag off', () => {
  it('answers no group and refuses every change, so nothing a student sees changes', async () => {
    const T = page(false);
    const got = await T.get(AID);
    expect(got).toMatchObject({ state: 'none', canStart: false, members: [], code: null });
    expect(await refusal(T.start(AID))).toBe('off');
    expect(await refusal(T.join(AID, 'KTVM'))).toBe('off');
  });
});

describe('TeamData in Demo Mode', () => {
  it('none (69): no group, Same Group as Last Time offers Jordan and Liam from Light Refraction Lab', async () => {
    const T = page();
    const got = await T.get(AID);
    expect(got.state).toBe('none');
    expect(got.canStart).toBe(true);
    expect(got.needsOk).toBe(true);
    expect(got.last.fromTitle).toBe('Light Refraction Lab');
    expect(got.last.members.map(m => m.name)).toEqual(['Jordan Kim', 'Liam Chen']);
    expect(got.last.members.map(m => m.initials)).toEqual(['JK', 'LC']);
  });

  it('started (59): code KTVM, Cece started it, Jordan and Liam joined after', async () => {
    const T = page();
    T.demo('started');
    const got = await T.get(AID);
    expect(got.state).toBe('ok');
    expect(got.code).toBe('KTVM');
    expect(got.needsOk).toBe(false);
    expect(got.members.map(m => [m.name, m.isMe, m.startedIt])).toEqual([
      ['Cece Adeyemi', true, true],
      ['Jordan Kim', false, false],
      ['Liam Chen', false, false],
    ]);
    const times = got.members.map(m => Date.parse(m.joinedAt));
    expect(times[0] < times[1] && times[1] < times[2]).toBe(true);
    expect(got.canStart).toBe(false);
    expect(got.last).toBe(null);
  });

  it('waiting (70), ok and refused', async () => {
    const T = page();
    T.demo('waiting');
    expect(await T.get(AID)).toMatchObject({ state: 'asking', code: 'KTVM', needsOk: true });
    T.demo('ok');
    expect(await T.get(AID)).toMatchObject({ state: 'ok', code: 'KTVM' });
    T.demo('refused');
    const no = await T.get(AID);
    expect(no).toMatchObject({ state: 'no', code: null, canStart: true });
    expect(no.members).toHaveLength(3);
  });

  it('start gives a new four-letter code from letters nobody misreads, waiting for the OK', async () => {
    const T = page();
    const got = await T.start(AID);
    expect(got.state).toBe('asking');
    expect(got.code).toMatch(/^[BCDFGHJKMNPQRSTVWXYZ]{4}$/);
    expect(got.code).not.toBe('KTVM');
    expect(got.members).toHaveLength(1);
    expect(got.members[0]).toMatchObject({ isMe: true, startedIt: true });
    expect(await refusal(T.start(AID))).toBe('already_in_group');
    expect(await refusal(T.join(AID, 'KTVM'))).toBe('already_in_group');
  });

  it('join takes a code typed any way; a wrong or full code is refused', async () => {
    const T = page();
    expect(await refusal(T.join(AID, 'zzzz'))).toBe('wrong_code');
    expect(await refusal(T.join(AID, 'hzpn'))).toBe('full');
    const got = await T.join(AID, ' k-t v m ');
    expect(got.state).toBe('asking');
    expect(got.members.map(m => m.name)).toEqual(['Noor Al-Rashid', 'Sam Blackwood', 'Cece Adeyemi']);
    expect(got.members[0].startedIt).toBe(true);
  });

  it('join tries stop after ten an hour, right or wrong', async () => {
    const T = page();
    for (let i = 0; i < 10; i++) expect(await refusal(T.join(AID, 'BBBB'))).toBe('wrong_code');
    expect(await refusal(T.join(AID, 'KTVM'))).toBe('too_many_tries');
  });

  it('a closed piece takes no group, and nobody leaves or is removed once it closes', async () => {
    const T = page();
    T.demo('started');
    ctx.TeamDataDemo.world().closed = true;
    expect(await refusal(T.leave(AID))).toBe('closed');
    expect(await refusal(T.remove(AID, 'demo-jordan'))).toBe('closed');
    T.demo('closed');
    expect((await T.get(AID)).canStart).toBe(false);
    expect(await refusal(T.start(AID))).toBe('closed');
    expect(await refusal(T.join(AID, 'KTVM'))).toBe('closed');
  });

  it('anyone can remove someone else, and the removal is kept for the teacher', async () => {
    const T = page();
    T.demo('started');
    expect(await refusal(T.remove(AID, 'demo-cece'))).toBe('not_in_group');
    const got = await T.remove(AID, 'demo-jordan');
    expect(got.members.map(m => m.name)).toEqual(['Cece Adeyemi', 'Liam Chen']);
    const kept = ctx.TeamDataDemo.world().byAid[AID].find(t => t.code === 'KTVM');
    expect(kept.removed).toEqual([{ id: 'demo-jordan', by: 'demo-cece', at: expect.any(String) }]);
  });

  it('leave takes the student out and the group goes on without them', async () => {
    const T = page();
    T.demo('started');
    const left = await T.leave(AID);
    expect(left.state).toBe('none');
    expect(await refusal(T.leave(AID))).toBe('not_in_group');
    const kept = ctx.TeamDataDemo.world().byAid[AID].find(t => t.code === 'KTVM');
    expect(kept.members.map(m => m.id)).toEqual(['demo-jordan', 'demo-liam']);
  });

  it('Same Group as Last Time puts only the starter in; the others are asked, not added', async () => {
    const T = page();
    const again = await T.again(AID);
    expect(again.members.map(m => [m.name, m.invited])).toEqual([
      ['Cece Adeyemi', false],
      ['Jordan Kim', true],
      ['Liam Chen', true],
    ]);
    expect(again.members[0].startedIt).toBe(true);
    expect(again.members[1].joinedAt).toBe(null);
    const team = ctx.TeamDataDemo.world().byAid[AID].find(t => t.startedBy === 'demo-cece');
    expect(team.members.map(m => m.id)).toEqual(['demo-cece']);
  });

  it('invited: the invite names who asked and who is in; accept joins without a code, decline says no', async () => {
    const T = page();
    T.demo('invited');
    const got = await T.get(AID);
    expect(got.state).toBe('none');
    expect(got.invite.from.name).toBe('Jordan Kim');
    expect(got.invite.members.map(m => m.name)).toEqual(['Jordan Kim']);
    const joined = await T.accept(AID);
    expect(joined.state).toBe('asking');
    expect(joined.members.map(m => [m.name, m.invited])).toEqual([
      ['Jordan Kim', false],
      ['Cece Adeyemi', false],
      ['Liam Chen', true],
    ]);
    expect(joined.invite).toBe(null);
    expect(await refusal(T.accept(AID))).toBe('already_in_group');
    const other = 'demo-poster';
    expect(await refusal(T.decline(AID))).toBe('not_invited');
    expect((await T.decline(other)).invite).toBe(null);
    expect(await refusal(T.accept(other))).toBe('not_invited');
  });

  it('sent: a student who has sent work cannot start, join or accept until they Unsend', async () => {
    const T = page();
    T.demo('sent');
    const got = await T.get(AID);
    expect(got).toMatchObject({ canStart: false, alreadySent: true });
    expect(await refusal(T.start(AID))).toBe('already_sent');
    expect(await refusal(T.join(AID, 'KTVM'))).toBe('already_sent');
    expect(await refusal(T.again(AID))).toBe('already_sent');
  });

  it('each piece has its own group', async () => {
    const T = page();
    await T.start(AID);
    expect((await T.get('demo-poster')).state).toBe('none');
  });

  it('cleanCode keeps the code letters only, in capitals, four at most', () => {
    const T = page();
    expect(T.cleanCode('kt-vm9x')).toBe('KTVM');
    expect(T.cleanCode('aeiou lo')).toBe('');
    expect(T.initials('Noor Al-Rashid')).toBe('NA');
  });
});
