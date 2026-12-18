// @ts-check
/* rec-group-model.js — a recording by a group of any size, the pure parts
   (docs/plans/audio-submissions-plan.md, slice G4s; artboards 55 and 56): who
   is in it, which parts are new since the student looked, the Mine filter, the
   words on a part's row and the faces beside it. Nothing here touches the page
   or the data; every function takes a Recording (shared/recording-model.js)
   and gives plain values. Colour is RecordingModel.colour: eight colours, a
   ninth person repeats one, and the student is always blue. */
export const RecGroupModel = (function () {
  'use strict';

  /** More than two people: a pair keeps the screens it has.*/
  function is(rec: Recording) {
    return !!(rec && rec.members && rec.members.length > 2);
  }

  function member(rec: Recording, id: string) {
    return (rec.members || []).filter((m: RecMember) => m.id === id)[0] || null;
  }

  /**
   * The student's own name is You; others by full name.
   **/
  function fullName(rec: Recording, id: string) {
    if (id === rec.me) return 'You';
    var m = member(rec, id);
    return m ? String(m.name) : 'Someone';
  }

  /**
   * You, or the first name.
   **/
  function firstName(rec: Recording, id: string) {
    if (id === rec.me) return 'You';
    var m = member(rec, id);
    return m ? String(m.name).split(' ')[0] : 'Someone';
  }

  /** "Sam", "Sam and Ines", "Sam, Ines and Ali", "Sam, Ines and 3 others".*/
  function nameList(names: string[]) {
    var n = names.length;
    if (n <= 1) return names[0] || '';
    if (n === 2) return names[0] + ' and ' + names[1];
    if (n === 3) return names[0] + ', ' + names[1] + ' and ' + names[2];
    var rest = n - 2;
    return names[0] + ', ' + names[1] + ' and ' + rest + (rest === 1 ? ' other' : ' others');
  }

  /** Parts someone else added that the student has not looked at yet.*/
  function newParts(rec: Recording) {
    return (rec.parts || []).filter((p: RecPart) => p.isNew && p.by !== rec.me);
  }

  /** The banner's words, or null when nothing is new: { count, title, from }.*/
  function banner(rec: Recording) {
    var fresh = newParts(rec);
    if (!fresh.length) return null;
    var seen: string[] = [];
    fresh.forEach(function (p: RecPart) {
      if (seen.indexOf(p.by) < 0) seen.push(p.by);
    });
    return {
      count: fresh.length,
      title: fresh.length + (fresh.length === 1 ? ' New Part' : ' New Parts'),
      from: nameList(seen.map(id => firstName(rec, id))),
    };
  }

  /** The parts the student recorded.*/
  function mine(rec: Recording) {
    return (rec.parts || []).filter((p: RecPart) => p.by === rec.me);
  }

  /**
   * The parts to list for a filter, each with its place in the whole recording (its number).
   *@param mode 'all' | 'mine'
   */
  function view(rec: Recording, mode: string) {
    return (rec.parts || [])
      .map((p: RecPart, i: number) => ({ p: p, i: i }))
      .filter(x => mode !== 'mine' || x.p.by === rec.me);
  }

  /** Everyone who talks in a part, its recorder first; a part nobody was named in is its recorder's.*/
  function speakersOf(p: RecPart) {
    var out: string[] = p.by ? [p.by] : [];
    (p.speakers || []).forEach(function (id: string) {
      if (out.indexOf(id) < 0) out.push(id);
    });
    return out;
  }

  /**
   * The words under a part's name, without its length: the recorder alone is a name; two who include the recorder are "A and B"; anyone else is "Recorded by A · A, B, C".
   **/
  function whoLine(rec: Recording, p: RecPart) {
    var who = speakersOf(p);
    if (who.length <= 1 && (!who[0] || who[0] === p.by)) return fullName(rec, p.by);
    if (who.length === 2 && who.indexOf(p.by) >= 0) return fullName(rec, who[0]) + ' and ' + fullName(rec, who[1]);
    return 'Recorded by ' + firstName(rec, p.by) + ' · ' + who.map(id => firstName(rec, id)).join(', ');
  }

  /**
   * What to put in a person's circle: You, or their initials.
   **/
  function initials(rec: Recording, id: string) {
    if (id === rec.me) return 'You';
    var m = member(rec, id);
    return m ? String(m.initials || '').slice(0, 3) : '?';
  }

  /**
   * The first people for the header: the student, then the others as listed.
   **/
  function headFaces(rec: Recording, n: number) {
    var ids = (rec.members || []).map((m: RecMember) => m.id);
    ids.sort((a: string, b: string) => (b === rec.me ? 1 : 0) - (a === rec.me ? 1 : 0));
    return ids.slice(0, n);
  }

  /**
   * The order in Who's Speaking: the recorder, then the people already ticked, then the rest, each as the group lists them.
   **/
  function whoOrder(rec: Recording, p: RecPart) {
    var ids = (rec.members || []).map((m: RecMember) => m.id);
    var on = speakersOf(p);
    var rest = ids.filter((id: string) => id !== p.by);
    var ticked = rest.filter((id: string) => on.indexOf(id) >= 0);
    var others = rest.filter((id: string) => on.indexOf(id) < 0);
    return (ids.indexOf(p.by) >= 0 ? [p.by] : []).concat(ticked, others);
  }

  /** The status line when the seam says who changed the recording last: { by, what: 'moved' | 'renamed' | 'unsent', part }.*/
  function changeWords(rec: Recording) {
    // lastChange is never set by s/rec-data*.ts or s/rec-shape.ts, so this line never shows (reported, not fixed).
    var c = rec && (rec as Recording & { lastChange?: { by: string; what: string; part?: string } }).lastChange;
    var verb = c && ({ moved: 'moved', renamed: 'renamed', unsent: 'unsent' } as Record<string, string>)[c.what];
    if (!c || !verb) return '';
    var what = c.what === 'unsent' ? 'the recording' : c.part ? '“' + c.part + '”' : 'a part';
    return firstName(rec, c.by) + ' ' + verb + ' ' + what;
  }

  return {
    is: is,
    nameList: nameList,
    newParts: newParts,
    banner: banner,
    mine: mine,
    view: view,
    speakersOf: speakersOf,
    whoLine: whoLine,
    fullName: fullName,
    firstName: firstName,
    initials: initials,
    headFaces: headFaces,
    whoOrder: whoOrder,
    changeWords: changeWords,
  };
})();

window.RecGroupModel = RecGroupModel; // bridge until the classic files that read it import it
