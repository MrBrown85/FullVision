// What a student may send for each piece of work now, what is in, and how much each of their groups has handed in, as the
// server's `work` and `group_work` routes send them (database/functions/student-work.sql, student-open.sql).
import type { Json } from '../change.ts';
import { oldestFirst } from '../when.ts';
import type { Listed, Parts, Whose } from './listed.ts';
import { PageOf } from './listed.ts';

type Reply = Readonly<Record<string, Json>>;

const TAKES = ['photos', 'files', 'writing', 'recording', 'link'] as const;
/** A file read in its own app. Not a Word file, whose words are the writing. */
const APPLE = 'application/vnd.apple.';
const OFFICE = 'application/vnd.openxmlformats-officedocument.';
const ENDINGS: Readonly<Record<string, string>> = {
  'application/msword': 'doc',
  [`${APPLE}pages`]: 'pages',
  'application/vnd.ms-powerpoint': 'ppt',
  [`${OFFICE}presentationml.presentation`]: 'pptx',
  'application/vnd.ms-excel': 'xls',
  [`${OFFICE}spreadsheetml.sheet`]: 'xlsx',
  [`${APPLE}keynote`]: 'key',
  [`${APPLE}numbers`]: 'numbers',
  'application/pdf': 'pdf',
};

function sentReply(page: PageOf, { id: work }: Listed, isOpen: boolean): Reply | null {
  const { parts, classId, student } = page;
  const [sent] = page.sent(work);
  if (!sent) return null;
  const isBegun = parts.teams.isBegun(classId, student, work);
  const revision = parts.returns.revisionOf(classId, { student, work });
  const isRevising = revision !== null && revision.state !== 'returned';
  const original = sent.files.flatMap(({ kind, type }) => (kind === 'original' && ENDINGS[type]) || [])[0];
  return {
    submission_id: sent.id,
    sent_at: sent.at,
    sent_by: sent.isByStudent ? 'student' : 'teacher',
    on_paper: sent.onPaper,
    is_late: sent.isLate,
    note: sent.note || null,
    pages: sent.files.filter(({ kind }) => kind === 'page').length,
    kept: original ?? null,
    grading: isBegun,
    can_change: sent.isByStudent && !isBegun && isOpen,
    can_send: !sent.isByStudent && !sent.onPaper && !isBegun && isOpen && !isRevising,
  };
}

/** What was typed is not in it, as the preview doesn't show writing. Null: the class is not here. */
export function workReply(parts: Parts, whose: Whose): Reply | null {
  const page = PageOf.open(parts, whose);
  if (!page) return null;
  const { sendWork, reflect } = page.course;
  const assessments = page.work.flatMap(work => {
    const { takes, due, afterDue: after, acceptUntil: until } = work;
    const window = page.window({ due, after, until });
    const isOpen = sendWork && takes.length > 0 && window.isOpen;
    const sent = sentReply(page, work, isOpen);
    if (!takes.length && !sent) return [];
    const files = takes.includes('files') ? 'photos_files' : 'photos';
    return [
      {
        id: work.id,
        students_send: takes.length ? files : 'nothing',
        takes: Object.fromEntries(TAKES.map(each => [each, takes.includes(each)])),
        open: isOpen,
        closes_on: window.closes,
        late_now: window.isLate,
        sent,
      },
    ];
  });
  return { ok: true, v: 1, send_work: sendWork, reflect_on_feedback: reflect, assessments };
}

export function groupReply(parts: Parts, whose: Whose): Reply | null {
  const page = PageOf.open(parts, whose);
  if (!page) return null;
  const isGrouped = ({ id }: Listed) =>
    parts.teams.on(whose.classId, id).some(({ isTogether, members }) => isTogether && members.includes(whose.student));
  const assessments = page.work.filter(isGrouped).map(({ id }) => {
    const mates = page.mates(id);
    const sent = mates.flatMap(mate => page.sent(id, mate));
    const [first] = [...sent].sort((one, other) => oldestFirst(one.at, other.at));
    const pages = sent.flatMap(({ files }) => files.filter(({ kind, arrivedAt }) => kind === 'page' && arrivedAt));
    return {
      id,
      members: mates.length,
      sent: sent.length > 0,
      pages: pages.length,
      you_sent: page.sent(id).length > 0,
      first_sent_at: first?.at ?? null,
    };
  });
  return { ok: true, assessments };
}
