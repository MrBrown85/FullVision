// Groups students made themselves, asking for the teacher's OK (teacher-mobile/team-phone.ts, team-phone-change.ts).
import { pieceOf, studentOf } from './parts.mjs';

const on = () => BuildFlags.on('workTogether');

export const askingCount = (cid, aid) => (on() ? TeamRequests.count(cid, aid) : 0);

/** The groups asking are read again, for the list's counts. */
export const refreshAsking = async cid => (on() ? void (await Promise.resolve(TeamRequests.refresh(cid)).catch(() => {})) : 0);

/** The groups asking on a piece. `changedId`: one that changed while the teacher was answering it. */
export async function asking(cid, aid, changedId) {
  const list = await TeamRequests.asking(cid).catch(() => []);
  const piece = list.find(p => p.assessmentId === aid);
  return ((piece && piece.groups) || []).map(g => ({
    id: g.id,
    askedAt: g.askedAt || '',
    names: TeamTeacherModel.shortNames(g.members),
    note: g.id === changedId ? 'Changed · Check Again' : TeamTeacherModel.noteOf(g, true),
  }));
}

/** OK or Say No to one group, as the teacher saw it, and the groups still asking. */
export async function answerGroup(cid, aid, id, ok, askedAt) {
  try {
    await TeamRequests.answer(cid, aid, id, ok ? 'ok' : 'no', askedAt);
    return asking(cid, aid);
  } catch (e) {
    return asking(cid, aid, e && e.code === 'changed' ? e.teamId || id : '');
  }
}

export async function okAllGroups(cid, aid) {
  await TeamRequests.okAll(cid, aid).catch(() => {});
  return asking(cid, aid);
}

const nameOf = (cid, sid) => displayName(studentOf(cid, sid)) || 'A Student';
const firstOf = (cid, sid) => nameOf(cid, sid).split(' ')[0];

function groupsOf(cid, aid) {
  const a = pieceOf(cid, aid) || {};
  const lists = a.collaboration === 'pair' ? a.pairs : a.collaboration === 'group' ? a.groups : [];
  return (lists || []).filter(Array.isArray).map(g => g.slice());
}

/** Who is in a group students made, and where each could go. */
export function groupMoves(cid, aid, id) {
  const made = TeamRequests.madeByStudents(cid, aid).find(t => t.id === id);
  const cols = groupsOf(cid, aid);
  return ((made && made.members) || []).map(sid => ({
    id: sid,
    name: nameOf(cid, sid),
    first: firstOf(cid, sid),
    to: [
      ...cols
        .map((g, i) => ({
          value: String(i),
          title: TeamTeacherModel.listNames(g.map(x => firstOf(cid, x))),
          own: g.includes(sid),
        }))
        .filter(g => !g.own),
      { value: 'new', title: 'New Group' },
      { value: 'none', title: 'Not in a Group' },
    ],
  }));
}

export async function moveToGroup(cid, aid, sid, to) {
  const at = to === 'new' || to === 'none' ? to : Number(to);
  const next = TeamTeacherModel.move(groupsOf(cid, aid), sid, at).filter(g => g.length >= 2);
  await TeamRequests.changeGroups(cid, aid, next).catch(() => {});
  return asking(cid, aid);
}
