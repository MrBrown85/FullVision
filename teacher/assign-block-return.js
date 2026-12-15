// @ts-check
/* assign-block-return.js — Return where the grading ends, on the Assignments page's class list.

   With the whole class on screen, a piece lists a block for each group or student: on rubric and competency work
   the name, the rows to grade, then the Overall Comment (teacher/assign-rubric-grading.js); on points and
   Complete/Incomplete work one row, with a group's members on a line under it (teacher/assign-ledger.js). The
   card's Return N Graded is in the card's header, so returning one group's grade meant scrolling back to the top
   (Colin, Dec 15 2026). In a class that returns grades When I Return Them:
   - a rubric or competency block ends with a place for its own Return, at the end of the line its Overall
     Comment is on (endHtml);
   - a group's ledger row has the place at the end of its members' line, or on a line of its own under them when
     they fill it (stripHtml). The row itself, and its comment's box, are exactly as they were;
   - a ledger's list ends with the card's own Return N Graded again (footHtml): one-line rows have no place.
   The place is always there, at one width, so nothing changes width and nothing comes up under the pointer or
   over text. It is empty while the block has nothing to return. It says:
   - Return (.rsg-return-btn, tinted as the card's Return N Graded is and sharing its rules) the moment a level, a
     tick or a mark waits as a draft, and at the first key typed in one of the block's boxes, when a Return would
     return the block (not while its work is out for revision or a quiz answer is still to assess). Text typed
     and deleted again takes it away;
   - one click returns it and it does not ask: the block is the grade on screen and names who gets it, as the
     grader dialog is. A box edited since it last saved is saved first, so what is returned is what is typed; a
     box that was not touched is never written. When that save changed what was typed (a score over the limit
     saved at the limit, a value put back) nothing is returned on that press: the teacher sees what was saved
     first. A group's Return returns the members still graded with the group; a member graded separately has a
     block and a Return of their own;
   - "Returned Dec 15" in its place once it is given, in the words of the mark beside the block's name. It repeats
     that mark on purpose: it is the answer where the click was, and on a tall block the name is out of sight.
   The place is where it was after the click, whatever closed or was drawn again above it: the page's scroll is
   moved by as much as the place moved. Who a Return returns is AssignReturns._returnDrafts'. The place is one of
   the page's return rows (data-return-row-aid), so the page's own sweep after each grading event keeps it up to
   date (AssignReturns._refreshReturns asks `inner`).

   What a block's boxes hold, which were edited and what their saves did is teacher/assign-block-boxes.js. */
import { AssignBlockBoxes, BLOCK } from './assign-block-boxes.js';
import { AssignReturns } from './assign-returns.js';
import { AssignRubricGrading } from './assign-rubric-grading.js';
import { LINE_ICONS } from '../shared/constants.js';
import { html, raw, setHtml } from '../shared/html.js';

// html-safe: a fixed icon (shared/constants.js)
const SEND = raw(LINE_ICONS.send);

/* A comment saves on its own timer, 800 ms after the last key (the criterion's: teacher/crit-comment.js), and no
   event follows that save. So the card's rows are looked at again just after it. */
const AFTER_TYPING_MS = 900;
/* A group's members' line under its ledger row: where that row's place is. */
const STRIP = '.rsg-group-members';

/** What a place says: Return (with its hover line), Returned (its words), or nothing.
 * @typedef {{ kind: 'return', title: string } | { kind: 'returned', words: string } | { kind: 'none' }} Says */

/** The class the list was last drawn for. */
let course = '';
/** Whether a place was last drawn for typing still unsaved. @type {WeakMap<Element, boolean>} */
const drawnTyping = new WeakMap();
/** The place a click is on and where it was in the window, noted before anything else hears the click.
 * @type {{ place: Element, top: number } | null} */
let press = null;

/** The students the Return of `sid`'s block returns. The list draws a group as one block, through the member its
 * grade is copied from: its members still graded with it. Any other block is one student.
 * @param {string} aid @param {string} sid @returns {string[]} */
function idsOf(aid, sid) {
  const row = AssignRubricGrading._groupRowFor(aid, sid);
  return row && row.view ? row.view.linked.slice() : [sid];
}
/** The name on `sid`'s block: the group's, or the student's.
 * @param {string} cid @param {string} aid @param {string} sid @returns {string} */
function nameOf(cid, aid, sid) {
  const row = AssignRubricGrading._groupRowFor(aid, sid);
  if (row && row.view) return row.view.label;
  const st = /** @type {FvStudent[]} */ (getStudents(cid)).find(x => x.id === sid);
  return st ? displayNameWithLast(st) : '';
}

/** The block a place is the end of: the rows it is in, or the ledger row its members' line is under.
 * @param {Element} place @returns {Element | null} */
function blockOf(place) {
  const strip = place.closest(STRIP);
  return place.closest(BLOCK) || (strip && strip.previousElementSibling);
}
/** A block's place: in it, or on the members' line under a ledger row. @param {Element} block */
function placeOf(block) {
  const strip = block.nextElementSibling;
  const found =
    block.querySelector('.rsg-return') || (strip && strip.matches(STRIP) && strip.querySelector('.rsg-return'));
  return /** @type {AssignReturnEl | null} */ (/** @type {unknown} */ (found || null));
}

/** True when a Return would return one of `ids` once they have a draft: the rule of GraderWork.draftsIn
 * (shared/grader.js, _returnable: not work out for revision, not a quiz with an answer still to assess), and not
 * a piece marked Missing or Excused, which is never a draft.
 * @param {string} cid @param {string} aid @param {string[]} ids @returns {boolean} */
function couldReturn(cid, aid, ids) {
  /** @type {Record<string, unknown>} */
  const waits = window.QuizPiece ? window.QuizPiece.assessing(cid, aid) : {};
  return ids.some(id => !GraderWork.heldForRevision(cid, id, aid) && !waits[id] && !isScoreLocked(cid, id, aid));
}

/** When the block's grade was given, in the words of the mark beside its name (AssignReturns' Returned): the first
 * of `ids` whose piece is returned, with its date when one is known. Null when none of them has their grade.
 * @param {string} cid @param {string} aid @param {string[]} ids @returns {string | null} */
function returnedWords(cid, aid, ids) {
  const given = ids.filter(id => GradeState.stateOf(cid, id, aid) === GradeState.RETURNED);
  if (!given.length) return null;
  const dated = given.map(id => getGradeReturn(cid, id, aid)).find(row => row && row.returned_at);
  return dated ? 'Returned ' + formatShortDate(dated.returned_at) : 'Returned';
}

/** What the end of `sid`'s block says, by the rule of the mark beside its name: Return while a grade of the block
 * waits as a draft or is being typed, Returned with its date once it is given, and nothing with nothing to return
 * (a status with nothing in, work out for revision, a quiz answer still to assess).
 * @param {string} cid @param {FvAssessment} a @param {string} sid @param {boolean} typing @returns {Says} */
function saysOf(cid, a, sid, typing) {
  const ids = idsOf(a.id, sid);
  // The drafts Return returns (GraderWork leaves out a piece held for a revision or a quiz still to assess).
  const waiting = /** @type {string[]} */ (GraderWork.draftsIn(cid, a.id, ids));
  if (!waiting.length) {
    if (typing && couldReturn(cid, a.id, ids)) return { kind: 'return', title: '' };
    const words = returnedWords(cid, a.id, ids);
    return words ? { kind: 'returned', words } : { kind: 'none' };
  }
  // A grade the students were given before this change: they still see it (the dialog's line says so too).
  const area = /** @type {AssignReturnArea | null} */ (GraderWork.returnArea(cid, a, sid, ids));
  const given = area && area.given;
  const still = given
    ? ' ' +
      nameOf(cid, a.id, sid) +
      ' still sees the grade you returned' +
      (given.returnedAt ? ' ' + formatShortDate(given.returnedAt) : '') +
      '.'
    : '';
  return { kind: 'return', title: GradeState.draftsSentence(cid, waiting) + still };
}

/** The place's inside for what it says; null for nothing.
 * @param {Says} says @param {string} cid @param {FvAssessment} a @param {string} sid */
function view(says, cid, a, sid) {
  if (says.kind === 'none') return null;
  if (says.kind === 'returned') return html`<span class="ret-returned">${says.words}</span>`;
  return html`<button
    type="button"
    class="rsg-return-btn"
    data-action="returnOne"
    data-aid="${a.id}"
    data-sid="${sid}"
    title="${says.title}"
    aria-label="${'Return, ' + nameOf(cid, a.id, sid) + ', ' + (a.title || 'Assessment')}"
    >${SEND}Return</button
  >`;
}

/** Brings one place up to date and answers its HTML. A Return that stays a Return keeps its very button, with a
 * new hover line: a button swapped out under the pointer loses its click.
 * @param {AssignReturnEl} el @param {string} cid @param {FvAssessment} a @returns {string} */
function show(el, cid, a) {
  const sid = el.dataset.returnRowSid || '';
  const typing = AssignBlockBoxes.typingIn(blockOf(el));
  const says = saysOf(cid, a, sid, typing);
  const inside = view(says, cid, a, sid);
  const markup = String(inside || '');
  drawnTyping.set(el, typing);
  if (markup === el._returnsHtml) return markup;
  const button = el.querySelector('.rsg-return-btn');
  if (button && says.kind === 'return') button.setAttribute('title', says.title);
  else setHtml(/** @type {HTMLElement} */ (/** @type {unknown} */ (el)), inside || html``);
  el._returnsHtml = markup;
  return markup;
}

/** A block's place, with what it says inside. @param {string} aid @param {string} sid
 * @param {ReturnType<typeof view>} inside */
function placeView(aid, sid, inside) {
  // The page's sweep compares what it would draw with what was drawn here (AssignReturns._seedReturns).
  AssignReturns._drawnReturn('r' + aid + '|' + sid, String(inside || ''));
  return html`<div class="rsg-return" tabindex="-1" data-return-row-aid="${aid}" data-return-row-sid="${sid}">${inside}</div>`;
}
/** The piece, in a class that returns grades When I Return Them; null in any other class, where nothing here is
 * drawn. @param {string} cid @param {string} aid @returns {FvAssessment | null} */
function held(cid, aid) {
  const a = AssignReturns._holdsGrades(cid) ? /** @type {FvAssessment | null} */ (_assessmentById(cid, aid)) : null;
  if (!a) return null;
  line();
  course = cid;
  return a;
}

/** The line a block's Overall Comment `field` is on, and in a class that returns grades When I Return Them the
 * place for the block's Return at its end. In any other class the line is exactly what it was.
 * @param {string} cid @param {string} aid @param {string} sid @param {string} field @returns {string} */
function endHtml(cid, aid, sid, field) {
  wire();
  // html-safe: `field` is the list's own Overall Comment, built and escaped by _overallCommentFieldHtml
  const box = raw(field);
  const a = held(cid, aid);
  if (!a) return String(html`<div class="rsg-overall">${box}</div>`);
  const place = placeView(aid, sid, view(saysOf(cid, a, sid, false), cid, a, sid));
  return String(html`<div class="rsg-overall has-return">${box}${place}</div>`);
}

/** A group's members' line under its ledger row (`strip`, or a separated member's note), ending with the place
 * for the row's Return in a class that returns grades When I Return Them. '' and any other class: as given.
 * @param {string} cid @param {string} aid @param {string} sid @param {string} strip @returns {string} */
function stripHtml(cid, aid, sid, strip) {
  const a = strip ? held(cid, aid) : null;
  const at = strip.lastIndexOf('</div>');
  if (!a || at < 0) return strip;
  wire();
  const place = placeView(aid, sid, view(saysOf(cid, a, sid, false), cid, a, sid));
  // html-safe: `strip` is the list's own line (_groupMembersStripHtml, escaped), opened to end with the place
  const open = raw(strip.slice(0, at));
  return String(html`${open}${place}</div>`);
}

/** The end of a ledger's list: the card's Return N Graded again, under the header's own rule and with its action
 * (the page's sweep keeps both). Empty with nothing to return; '' in a class that holds no grades.
 * @param {string} cid @param {FvAssessment} a @returns {string} */
function footHtml(cid, a) {
  if (!held(cid, a.id)) return '';
  const drawn = AssignReturns._returnDraftsButtonHtml(cid, a, AssignReturns._returnShownIds(cid));
  // html-safe: built by AssignReturns._returnDraftsButtonHtml, as the header's is
  const button = raw(AssignReturns._drawnReturn('s' + a.id, drawn));
  return String(html`<div class="ldg-return-foot" data-return-slot-aid="${a.id}">${button}</div>`);
}

/** For the page's sweep of its return rows: a block's place is brought up to date here and its HTML answered, so
 * the sweep finds nothing left to change; null for the row under one student's own grader, which is
 * AssignReturns' to draw.
 * @param {AssignReturnEl} el @param {string} cid @param {FvAssessment} a @returns {string | null} */
function inner(el, cid, a) {
  return el.classList.contains('rsg-return') ? show(el, cid, a) : null;
}

/** Where `el` is in the window. @param {Element} el @returns {number} */
function topOf(el) {
  return el.getBoundingClientRect ? el.getBoundingClientRect().top : 0;
}
/** Puts `el` back at `top` in the window by moving the page's scroll: a comment box that closed above it, or a
 * list drawn again, moved it from under the pointer. @param {Element} el @param {number} top */
function keepAt(el, top) {
  const moved = topOf(el) - top;
  if (Math.abs(moved) < 1) return;
  for (let s = el.parentElement; s; s = s.parentElement) {
    if (s.scrollHeight > s.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(s).overflowY)) {
      s.scrollTop += moved;
      return;
    }
  }
}

/** Says `words` once to a screen reader, through the page's one quiet line for Returns. @param {string} words */
function say(words) {
  const line = document.getElementById('rsg-return-said');
  if (!line) return;
  line.textContent = '';
  setTimeout(() => {
    line.textContent = words;
  }, 50);
}

/** After a block's Return: its place keeps its spot in the window and takes the focus, so Tab goes on to the next
 * block. When the card has left the list (To Return lists only cards with a draft), the card that followed it
 * is brought into view and its head takes the focus.
 * @param {string} aid @param {string} sid @param {HTMLElement} place @param {number} top @param {string} next */
function settle(aid, sid, place, top, next) {
  const now = place.isConnected
    ? place
    : /** @type {HTMLElement | null} */ (
        document.querySelector(
          '#main .rsg-return[data-return-row-aid="' + aid + '"][data-return-row-sid="' + sid + '"]',
        )
      );
  if (now) {
    // The focus leaves the comment's line for a moment, so the comment bank's row under it goes (crit-bank.js).
    const at = /** @type {HTMLElement | null} */ (document.activeElement);
    if (at && now.parentElement && now.parentElement.contains(at) && at !== now) at.blur();
    keepAt(now, top);
    now.focus({ preventScroll: true });
    return;
  }
  const card = next ? document.getElementById(next) : null;
  const head = /** @type {HTMLElement | null} */ (card && card.querySelector('.assess-header'));
  if (!head) return;
  if (head.scrollIntoView) head.scrollIntoView({ block: 'nearest' });
  // The head itself, not a button in it: a second press of the key that returned must not press anything.
  head.setAttribute('tabindex', '-1');
  head.focus({ preventScroll: true });
}

/** A press on a Return of the page. False when it is not a block's (the caller then returns it its own way). A
 * block's edited boxes are saved, then it is returned at once; but when a save changed what was typed, on this
 * press or as the box was left for it, nothing is returned and Return stays. While the card still has a draft it
 * stays on the list whatever Show is on, so its rows are brought up to date in place (`sweep`) and nothing is
 * drawn again. With none left the page's own rule runs (`after`): with To Return pressed the card leaves the list.
 * @param {string} cid @param {string} aid @param {HTMLElement | null} button
 * @param {() => void} sweep @param {() => void} after @returns {boolean} */
function clicked(cid, aid, button, sweep, after) {
  const place = /** @type {HTMLElement | null} */ (button ? button.closest('.rsg-return') : null);
  if (!place) return false;
  const sid = place.dataset.returnRowSid || '';
  const top = press && press.place === place ? press.top : topOf(place);
  press = null;
  const block = blockOf(place);
  const slip = AssignBlockBoxes.slipped(block);
  if (!AssignBlockBoxes.saveBoxes(block) || slip) {
    sweep();
    return true;
  }
  // The card after this one on the list, or the one before the last.
  const card = place.closest('.assess-card');
  const cards = card ? Array.from(document.querySelectorAll('#main .assess-card')) : [];
  const beside = cards[cards.indexOf(/** @type {Element} */ (card)) + 1] || cards[cards.length - 2];
  if (AssignReturns._returnDrafts(cid, aid, idsOf(aid, sid))) say('Returned to ' + nameOf(cid, aid, sid));
  if (GraderWork.draftsIn(cid, aid, AssignReturns._returnShownIds(cid)).length) sweep();
  else after();
  settle(aid, sid, place, top, beside && beside !== card ? beside.id : '');
  return true;
}

/** @type {ReturnType<typeof setTimeout> | undefined} */
let typingTimer;
/** A key typed in a box of `block`, on `card`. The block's place follows the typing at once (Return at the first
 * key, gone again when the text is back to what it was), and the card's rows are looked at again once the box has
 * saved. In a class that holds no grades there is no place, and nothing to look at.
 * @param {Element} block @param {Element} card */
function typed(block, card) {
  const aid = card.id.slice(3);
  const place = placeOf(block);
  if (!place) return;
  const a = AssignBlockBoxes.typingIn(block) !== !!drawnTyping.get(place) ? _assessmentById(course, aid) : null;
  if (a) show(place, course, a);
  clearTimeout(typingTimer);
  // Only while the card is still on the page: the teacher may have gone to another by then.
  typingTimer = setTimeout(() => {
    if (document.getElementById('ac-' + aid)) AssignReturns._returnsAfterEvent({ aid });
  }, AFTER_TYPING_MS);
}
/** A click, before anything else hears it: where the place under it is now. @param {Event} e */
function pressed(e) {
  const t = /** @type {Element | null} */ (e.target);
  const place = t && t.closest ? t.closest('.rsg-return') : null;
  press = place ? { place, top: topOf(place) } : null;
}

/** Listens on the page, once, from the first block that is drawn. @type {WeakSet<Document>} */
const wired = new WeakSet();
function wire() {
  AssignBlockBoxes.wire(typed);
  if (wired.has(document)) return;
  wired.add(document);
  document.addEventListener('click', pressed, true);
}
/** The one quiet line a screen reader hears a Return on ("Returned to Group 1"), made with the first place. */
function line() {
  if (document.getElementById('rsg-return-said') || !document.body) return;
  const said = document.createElement('div');
  said.id = 'rsg-return-said';
  said.className = 'help-sr-only';
  said.setAttribute('role', 'status');
  document.body.appendChild(said);
}

export const AssignBlockReturn = { clicked, endHtml, footHtml, inner, stripHtml };

window.AssignBlockReturn = AssignBlockReturn; // bridge: the grid and the page's return rows read it by this name
