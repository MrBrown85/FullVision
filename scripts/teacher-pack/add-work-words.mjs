// What Add Work says about a student's work, in the phone page's words (teacher-mobile/add-work.ts, split-scan.ts), and
// whose name is written at the top of a page.
const g = globalThis;

export function day(iso, options = { month: 'short', day: 'numeric' }) {
  const d = new Date(String(iso || '').length === 10 ? iso + 'T00:00:00' : iso || NaN);
  return isNaN(d) ? '' : d.toLocaleString('en-CA', options);
}

const photos = work =>
  (work.files || []).length
    ? g._plural(work.files.length, 'photo', 'photos')
    : (work.links || []).length
      ? g._plural(work.links.length, 'link', 'links')
      : '';

// "Nothing in", "2 photos, Oct 30", "Handed in on paper".
export function already(work) {
  if (!work) return 'Nothing in';
  if (work.on_paper) return 'Handed in on paper';
  return [photos(work) || 'Handed in', day(work.sent_at || work.created_at)].filter(Boolean).join(', ');
}

// What is in, and what Replace Them would delete: "Cece already sent 2 photos".
export function conflict(who, work) {
  return {
    line: work.on_paper ? who + ' handed it in on paper' : who + ' already sent ' + (photos(work) || 'work'),
    when: day(work.sent_at || work.created_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
    onPaper: !!work.on_paper,
    pages: (work.files || []).length,
    warning: work.on_paper ? '' : 'Deleted ' + ((work.files || []).length ? 'photos' : 'work') + ' can’t come back.',
  };
}

/* The student named at the top of a page, from the lines Vision read there: the line marked Name first, then a line that
   is one student's name and nothing else. Two students' names are no one's. Only ever offered: a tap names the piece. */
export function named(lines, list) {
  const found = new Set();
  let close = '';
  for (const line of lines || []) {
    const label = /\bname\b[\s:._-]*(.*)$/i.exec(line);
    // The space: a file name's ending is dropped ("J.Smith"), and this is not one.
    const got = g.NameMatch.match((label ? label[1] : line) + ' ', list);
    if (label && got.kind === 'one') return got.sid;
    if (label && got.kind === 'close') close = got.sid;
    if (got.kind === 'one') found.add(got.sid);
  }
  return found.size === 1 ? [...found][0] : found.size ? '' : close;
}

/** Why pages weren't added; '' when they were. */
export function refusal(res, who) {
  if (res.result === 'sent') return '';
  if (res.result === 'too_many_pages')
    return res.room > 0
      ? `Only ${res.room}${res.room === 1 ? ' more page fits' : ' more pages fit'}. Work can have 30 pages at most.`
      : 'This work already has 30 pages, the most it can have.';
  if (res.result === 'storage_full') return 'This phone is full. Free some space, then try again.';
  if (res.result === 'not_available') return "Adding work isn't ready for this class yet.";
  if (res.result === 'not_found') return who + ' is no longer in this class.';
  return "The photos couldn't be kept. Try again.";
}
