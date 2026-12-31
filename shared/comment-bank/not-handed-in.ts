/* What a comment says of work not handed in, and of classes missed. */
import { CommentRealiser as R } from '../comment-realiser.ts';
import { _cap, numberIn, numberWords } from './words.ts';

/* A title in quotes as the end of a sentence: the period inside the
   closing quote, a title's own ? or ! in place of it. */
function _quotedEnd(title: string) {
  return R.finish(R.quoteTitle(title) + '.');
}

const _quotedMid = R.quoteTitle;

/* The work labelled Missing as one sentence: "One assignment is not
   handed in: “{title}.”"; two titles joined with "and"; three or more
   as the count, with the largest group of three or more titles sharing
   the words before a colon ("Fifteen assignments are not handed in,
   including six Current Events assignments."). Nothing else is inferred.
   nh: notHandedIn() { count, titles, groups }. '' with none. */
export function notHandedInSentence(nh: CbNotHandedIn | null | undefined) {
  const n = (nh && nh.count) || 0;
  const titles = (nh && nh.titles) || [];
  if (!n) return '';
  if (n === 1 && titles[0]) return 'One assignment is not handed in: ' + _quotedEnd(titles[0]);
  if (n === 2 && titles[0] && titles[1])
    return 'Two assignments are not handed in: ' + _quotedMid(titles[0]) + ' and ' + _quotedEnd(titles[1]);
  const group = (nh as CbNotHandedIn).groups && (nh as CbNotHandedIn).groups[0];
  return (
    _cap(numberWords(n)) +
    ' assignments are not handed in' +
    (group ? ', including ' + numberIn(group.count) + ' ' + group.name + ' assignments.' : '.')
  );
}

/* The same facts as slots, for the Not Handed In frames (bank m02-m21):
   title (one, quoted) when exactly one is labelled Missing; titles
   ("“A” and “B”") when exactly two; many ('yes') when three or more with
   no group; group ("six Current Events assignments") when there is one.
   Each is '' otherwise, so a frame fits only the case its wording
   states. The count is the missingCount slot. */
/** @type {(nh: CbNotHandedIn) => Record<string, string>} */
export function missingSlots(nh: CbNotHandedIn): Record<string, string> {
  const n = (nh && nh.count) || 0;
  const titles = (nh && nh.titles) || [];
  const group = nh && nh.groups && nh.groups[0];
  return {
    title: n === 1 && titles[0] ? _quotedMid(titles[0]) : '',
    titles: n === 2 && titles[0] && titles[1] ? _quotedMid(titles[0]) + ' and ' + _quotedMid(titles[1]) : '',
    many: n >= 3 && !group ? 'yes' : '',
    group: n >= 3 && group ? numberIn(group.count) + ' ' + group.name + ' assignments' : '',
  };
}

/* The work labelled Missing, oldest first: { count, titles, groups }.
   A group is three or more titles sharing the words before a colon
   ("Current Events: Week 3"), as { name, count }, largest first. */
export function notHandedIn<T extends { title?: string }>(list: T[], dateOf: (a: T) => string) {
  const sorted = list.slice().sort(function (x, y) {
    return (
      String(dateOf(x)).localeCompare(String(dateOf(y))) || String(x.title || '').localeCompare(String(y.title || ''))
    );
  });
  const titles = sorted.map(function (a) {
    return String(a.title || '').trim();
  });
  const byName: Record<string, number> = {};
  const order: string[] = [];
  titles.forEach(function (t) {
    const i = t.indexOf(':');
    const name = i > 0 ? t.slice(0, i).trim() : '';
    if (!name) return;
    if (!byName[name]) {
      byName[name] = 0;
      order.push(name);
    }
    byName[name]++;
  });
  const groups = order
    .filter(function (name) {
      return byName[name] >= 3;
    })
    .map(function (name) {
      return { name: name, count: byName[name] };
    })
    .sort(function (x, y) {
      return y.count - x.count;
    });
  return { count: titles.length, titles: titles, groups: groups };
}

/* What the attendance sentence says after "{He} has": "missed three
   classes and been late once"; "missed 12 classes"; "been late twice".
   '' when neither field has a count. */
export function attendanceText(absent: number | null, late: number | null) {
  const a = Math.floor(Number(absent)) || 0;
  const l = Math.floor(Number(late)) || 0;
  const bits = [];
  if (a > 0) bits.push('missed ' + numberIn(a) + (a === 1 ? ' class' : ' classes'));
  if (l > 0) bits.push('been late ' + R.times(l));
  return bits.join(' and ');
}

/* The same counts as slots for the attendance frames (bank h61-h78):
   absentClasses "three classes" ("one class"), lateTimes "once" /
   "twice" / "three times", each '' at zero or empty; absentOnly and
   lateOnly 'yes' when the other count is zero or empty. */
/** @type {(absent: number | null, late: number | null) => Record<string, string>} */
export function attendanceSlots(absent: number | null, late: number | null): Record<string, string> {
  const a = Math.floor(Number(absent)) || 0;
  const l = Math.floor(Number(late)) || 0;
  return {
    absentClasses: a > 0 ? numberIn(a) + (a === 1 ? ' class' : ' classes') : '',
    lateTimes: l > 0 ? R.times(l) : '',
    absentOnly: a > 0 && !l ? 'yes' : '',
    lateOnly: l > 0 && !a ? 'yes' : '',
  };
}

/* Work labelled Missing up to the report's end, whatever its term
   (facts().notHandedIn; the record's count for facts built without it). */
export function _missingCount(f: CbFacts) {
  if (f.notHandedIn && f.notHandedIn.count != null) return Number(f.notHandedIn.count) || 0;
  return (f.record && f.record.missing) || 0;
}
