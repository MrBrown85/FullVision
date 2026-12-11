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

  /** More than two people: a pair keeps the screens it has. @param {any} rec */
  function is(rec) {
    return !!(rec && rec.members && rec.members.length > 2);
  }

  /** @param {any} rec @param {string} id */
  function member(rec, id) {
    return (rec.members || []).filter((/** @type {any} */ m) => m.id === id)[0] || null;
  }

  /** The student's own name is You; others by full name. @param {any} rec @param {string} id */
  function fullName(rec, id) {
    if (id === rec.me) return 'You';
    var m = member(rec, id);
    return m ? String(m.name) : 'Someone';
  }

  /** You, or the first name. @param {any} rec @param {string} id */
  function firstName(rec, id) {
    if (id === rec.me) return 'You';
    var m = member(rec, id);
    return m ? String(m.name).split(' ')[0] : 'Someone';
  }

  /** "Sam", "Sam and Ines", "Sam, Ines and Ali", "Sam, Ines and 3 others". @param {string[]} names */
  function nameList(names) {
    var n = names.length;
    if (n <= 1) return names[0] || '';
    if (n === 2) return names[0] + ' and ' + names[1];
    if (n === 3) return names[0] + ', ' + names[1] + ' and ' + names[2];
    var rest = n - 2;
    return names[0] + ', ' + names[1] + ' and ' + rest + (rest === 1 ? ' other' : ' others');
  }

  /** Parts someone else added that the student has not looked at yet. @param {any} rec */
  function newParts(rec) {
    return (rec.parts || []).filter((/** @type {any} */ p) => p.isNew && p.by !== rec.me);
  }

  /** The banner's words, or null when nothing is new: { count, title, from }. @param {any} rec */
  function banner(rec) {
    var fresh = newParts(rec);
    if (!fresh.length) return null;
    /** @type {string[]} */
    var seen = [];
    fresh.forEach(function (/** @type {any} */ p) {
      if (seen.indexOf(p.by) < 0) seen.push(p.by);
    });
    return {
      count: fresh.length,
      title: fresh.length + (fresh.length === 1 ? ' New Part' : ' New Parts'),
      from: nameList(seen.map(id => firstName(rec, id))),
    };
  }

  /** The parts the student recorded. @param {any} rec */
  function mine(rec) {
    return (rec.parts || []).filter((/** @type {any} */ p) => p.by === rec.me);
  }

  /** The parts to list for a filter, each with its place in the whole recording (its number). @param {any} rec @param {string} mode 'all' | 'mine' */
  function view(rec, mode) {
    return (rec.parts || [])
      .map((/** @type {any} */ p, /** @type {number} */ i) => ({ p: p, i: i }))
      .filter((/** @type {any} */ x) => mode !== 'mine' || x.p.by === rec.me);
  }

  /** Everyone who talks in a part, its recorder first; a part nobody was named in is its recorder's. @param {any} p */
  function speakersOf(p) {
    /** @type {string[]} */
    var out = p.by ? [p.by] : [];
    (p.speakers || []).forEach(function (/** @type {string} */ id) {
      if (out.indexOf(id) < 0) out.push(id);
    });
    return out;
  }

  /** The words under a part's name, without its length: the recorder alone is a name; two who include the recorder are "A and B"; anyone else is "Recorded by A · A, B, C". @param {any} rec @param {any} p */
  function whoLine(rec, p) {
    var who = speakersOf(p);
    if (who.length <= 1 && (!who[0] || who[0] === p.by)) return fullName(rec, p.by);
    if (who.length === 2 && who.indexOf(p.by) >= 0) return fullName(rec, who[0]) + ' and ' + fullName(rec, who[1]);
    return 'Recorded by ' + firstName(rec, p.by) + ' · ' + who.map(id => firstName(rec, id)).join(', ');
  }

  /** What to put in a person's circle: You, or their initials. @param {any} rec @param {string} id */
  function initials(rec, id) {
    if (id === rec.me) return 'You';
    var m = member(rec, id);
    return m ? String(m.initials || '').slice(0, 3) : '?';
  }

  /** The first people for the header: the student, then the others as listed. @param {any} rec @param {number} n */
  function headFaces(rec, n) {
    var ids = (rec.members || []).map((/** @type {any} */ m) => m.id);
    ids.sort((/** @type {string} */ a, /** @type {string} */ b) => (b === rec.me ? 1 : 0) - (a === rec.me ? 1 : 0));
    return ids.slice(0, n);
  }

  /** The order in Who's Speaking: the recorder, then the people already ticked, then the rest, each as the group lists them. @param {any} rec @param {any} p */
  function whoOrder(rec, p) {
    var ids = (rec.members || []).map((/** @type {any} */ m) => m.id);
    var on = speakersOf(p);
    var rest = ids.filter((/** @type {string} */ id) => id !== p.by);
    var ticked = rest.filter((/** @type {string} */ id) => on.indexOf(id) >= 0);
    var others = rest.filter((/** @type {string} */ id) => on.indexOf(id) < 0);
    return (ids.indexOf(p.by) >= 0 ? [p.by] : []).concat(ticked, others);
  }

  /** The status line when the seam says who changed the recording last: { by, what: 'moved' | 'renamed' | 'unsent', part }. @param {any} rec */
  function changeWords(rec) {
    var c = rec && rec.lastChange;
    var verb = c && /** @type {any} */ ({ moved: 'moved', renamed: 'renamed', unsent: 'unsent' })[c.what];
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
