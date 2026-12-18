// @ts-check
/* grader-audio-group-model.js — the pure parts of grading a recording by a group of any size (G4t; board 57,
   docs/plans/audio-submissions-plan.md). No page, no data layer: GraderAudioGroup (teacher/grader-audio-group.js)
   calls these and draws the answer. People come in the group's own order and are never ranked; a bar is a
   share of the talk time, nothing more. Colours are RecordingModel's eight; a ninth person repeats one. */
export const GraderAudioGroupModel = (function () {
  'use strict';

  /** A recording is graded as a group's when it has more than this many parts or more than two people. */
  var MANY_PARTS = 6;

  /**
   *@returns who spoke in it: the tagged speakers, else whoever recorded it
   */
  function speakersOf(part: RecPart | null): string[] {
    if (part && part.speakers && part.speakers.length) return part.speakers;
    return part && part.by ? [part.by] : [];
  }

  /** The id whose colour a part wears: its first speaker.*/
  function colourId(part: RecPart | null) {
    return speakersOf(part)[0] || (part && part.by) || '';
  }

  function isGroup(parts: RecPart[], members: { id: string }[]) {
    return (parts || []).length > MANY_PARTS || (members || []).length > 2;
  }

  /**
   * The short name of each member: the first name, unless two share it.
   **/
  function shortNames(members: { id: string; name: string }[]): Record<string, string> {
    var first = (n: string) =>
      String(n || '')
        .trim()
        .split(/\s+/)[0] || '';
    var seen: Record<string, number> = {};
    (members || []).forEach(m => {
      seen[first(m.name)] = (seen[first(m.name)] || 0) + 1;
    });
    var out: Record<string, string> = {};
    (members || []).forEach(m => {
      out[m.id] = seen[first(m.name)] > 1 ? String(m.name || '').trim() : first(m.name);
    });
    return out;
  }

  /**
   * Who spoke in a part, as short names: "Ali, Noor, Mateo".
   **/
  function whoWords(part: RecPart, members: { id: string; name: string }[]) {
    var short = shortNames(members);
    return speakersOf(part)
      .map(id => short[id])
      .filter(Boolean)
      .join(', ');
  }

  /** One row of Who Spoke per member, in the group's order: their parts, talk time and the bar's width (a share of
      the longest talker's time, 0–100, so the longest fills the bar). `none` marks a member with no parts.
     */
  function whoRows(
    parts: RecPart[],
    members: { id: string; name: string; initials?: string }[],
    fmt: (ms: number) => string,
    talkTime: (parts: RecPart[], members: { id: string }[]) => { id: string; ms: number; parts: number }[],
  ) {
    var time = talkTime(parts, members);
    var most = time.reduce((m, t) => Math.max(m, t.ms), 0);
    return members.map((m, i) => {
      var t = time[i];
      return {
        id: m.id,
        name: m.name,
        initials: m.initials || String(m.name || '?').charAt(0),
        parts: t.parts,
        ms: t.ms,
        time: fmt(t.ms),
        pct: most ? Math.round((t.ms / most) * 100) : 0,
        none: t.parts === 0,
      };
    });
  }

  /** "3 Parts · 4:28", "1 Part · 2:05", or "Hasn’t Recorded · 0:00".*/
  function whoNote(row: { parts: number; time: string }) {
    return row.parts
      ? row.parts + (row.parts === 1 ? ' Part' : ' Parts') + ' · ' + row.time
      : 'Hasn’t Recorded · ' + row.time;
  }

  /**
   * The ids speaking in the part at `index`.
   **/
  function speakingAt(parts: RecPart[], index: number): string[] {
    return index >= 0 && parts[index] ? speakersOf(parts[index]) : [];
  }

  /** The list behind "All 11 Parts": number, name, who and length of each part; `playing` marks the one at `index`.
   */
  function partList(
    parts: RecPart[],
    members: { id: string; name: string }[],
    index: number,
    fmt: (ms: number) => string,
    lenOf: (p: RecPart) => number,
    labelOf: (p: RecPart, n: number) => string,
  ) {
    return parts.map((p, i) => ({
      id: p.id,
      n: i + 1,
      name: labelOf(p, i + 1),
      who: whoWords(p, members),
      len: fmt(lenOf(p)),
      playing: i === index,
    }));
  }

  /**
   * The header line: "Part 4 of 11 · Interview, Part 1" (the name only when the part has one).
   **/
  function headLine(part: RecPart, index: number, count: number) {
    var name = part && typeof part.name === 'string' ? part.name.trim() : '';
    return 'Part ' + (index + 1) + ' of ' + count + (name ? ' · ' + name : '');
  }

  /** Under the rubric: who has not recorded a part. "Fatima hasn’t recorded a part." / "Fatima and Sam haven’t recorded a part." / "Fatima, Sam and Ana …"; '' when everyone has.
   */
  function missingWords(members: { id: string; name: string }[], rows: { id: string; parts: number }[]) {
    var short = shortNames(members);
    var names = rows
      .filter(r => r.parts === 0)
      .map(r => short[r.id])
      .filter(Boolean);
    if (!names.length) return '';
    var list = names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
    return list + (names.length === 1 ? ' hasn’t' : ' haven’t') + ' recorded a part.';
  }

  /** The tick times under a group's waveform: a few evenly spaced, never one per part. Each is { ms }; first and last are the ends.
     @param width the waveform's width in px @param [each] room per label, px */
  function evenTicks(total: number, width: number, each?: number) {
    var n = Math.max(2, Math.min(6, Math.floor(width / (each || 90))));
    var out = [];
    for (var i = 0; i < n; i++) out.push(Math.round((total * i) / (n - 1)));
    return out;
  }

  return {
    MANY_PARTS: MANY_PARTS,
    speakersOf: speakersOf,
    colourId: colourId,
    isGroup: isGroup,
    shortNames: shortNames,
    whoWords: whoWords,
    whoRows: whoRows,
    whoNote: whoNote,
    speakingAt: speakingAt,
    partList: partList,
    headLine: headLine,
    missingWords: missingWords,
    evenTicks: evenTicks,
  };
})();

window.GraderAudioGroupModel = GraderAudioGroupModel; // bridge until the classic files that read it import it
