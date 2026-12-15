// @ts-check
/* assign-block-boxes.js — the boxes of a block on the Assignments page's class list, for the block's own Return
   (teacher/assign-block-return.js).

   A block (a group's or a student's rows, or a ledger's row) has boxes the teacher types in: the Overall Comment,
   a comment on a criterion, a Single-Point rubric's Work On and Went Beyond, a points box. Each saves itself when
   it is left (AssignInputs._handleBlur), and the comments also on a timer. This file knows, for each box:
   - what it held when the teacher went into it, so a block's Return can follow the typing (typingIn);
   - whether it has been edited since it last saved, and what was typed. A Return saves the edited boxes first
     (saveBoxes) and never an untouched one, which may hold older text than what is saved;
   - whether its save changed what was typed (a score over the limit saved at the limit, a value put back). The
     press that caused it returns nothing (slipped): the teacher sees what was saved first.
   And, in every class: a student with two blocks on one piece (a rubric and a competency outside it) has an
   Overall Comment box in each, for the one comment. What is typed in one is shown in the other, so leaving the
   other cannot save its old text over the comment. */
import { AssignInputs } from './assign-inputs.js';

/* A block, and the boxes in it that save what is typed: each saves when it is left (AssignInputs._handleBlur). */
export const BLOCK = '.rsg-student, .ldg-row';
export const BOXES = '[data-action-blur], .rsg-crit-input, .gb-pts-input';

/** A box the teacher can type in. @typedef {HTMLInputElement | HTMLTextAreaElement} Box */

/** What the box the teacher is in held when they went into it. @type {WeakMap<Element, string>} */
const heldBefore = new WeakMap();
/** The boxes edited since they last saved, each with what was typed in it. @type {WeakMap<Element, string>} */
const edited = new WeakMap();
/** Presses so far, of a pointer or a key: a click belongs to the press before it. */
let presses = 0;
/** The block whose box, on being left, saved something other than what was typed, and the press that left it.
 * @type {{ block: Element | null, press: number } | null} */
let corrected = null;

/** True while the teacher is in one of `block`'s boxes and it no longer holds what it held when they went in: text
 * not saved yet, or being saved. A block that takes no grade (Missing, Excused) has nothing to return.
 * @param {Element | null} block @returns {boolean} */
function typingIn(block) {
  const box = /** @type {Box | null} */ (document.activeElement);
  if (!block || !box || !block.contains(box) || block.classList.contains('has-status')) return false;
  const was = heldBefore.get(box);
  return was != null && box.value.trim() !== was.trim();
}

/** True when `now`, what a box holds after it saved, is what was `typed` in it: the same words, or the same number
 * written another way. @param {string} typed @param {string} now @returns {boolean} */
function asTyped(typed, now) {
  const [a, b] = [typed.trim(), now.trim()];
  if (a === b) return true;
  const [x, y] = [Number(a.replace(',', '.')), Number(b.replace(',', '.'))];
  return a !== '' && b !== '' && isFinite(x) && x === y;
}

/** Saves the boxes of `block` edited since they last saved, the way leaving them does, so a Return gives what is
 * typed even when the click comes with a box still in use (a touch, Safari, the keys). A box that was not
 * touched is left alone: it may hold older text than what is saved. False when a save changed what was typed
 * (a score saved at the limit, a value put back, anything said with an Undo).
 * @param {Element | null} block @returns {boolean} */
function saveBoxes(block) {
  let kept = true;
  if (!block) return kept;
  block.querySelectorAll(BOXES).forEach(el => {
    const box = /** @type {Box} */ (el);
    const typed = edited.get(box);
    if (typed == null) return;
    const toast = document.getElementById('undo-toast');
    AssignInputs._handleBlur({ target: box, relatedTarget: null });
    edited.delete(box);
    if (!asTyped(typed, box.value) || document.getElementById('undo-toast') !== toast) kept = false;
    if (heldBefore.has(box)) heldBefore.set(box, box.value);
  });
  return kept;
}

/** True, once, when the box left by this very press saved something other than what was typed in it.
 * @param {Element | null} block @returns {boolean} */
function slipped(block) {
  const slip = !!corrected && corrected.block === block && corrected.press === presses;
  corrected = null;
  return slip;
}

/** The student's other Overall Comment boxes on the card take what `box` holds. They are not in use and hold
 * nothing of their own: each is the same one comment. @param {Element} card @param {Box} box */
function twins(card, box) {
  card.querySelectorAll('.rsg-overall-comment').forEach(el => {
    const twin = /** @type {HTMLTextAreaElement} */ (el);
    if (twin === box || twin.dataset.sid !== box.dataset.sid || twin.dataset.aid !== box.dataset.aid) return;
    twin.value = box.value;
    twin.classList.toggle('has-text', !!box.value.trim());
  });
}
/** The teacher goes into a box of a block: what it holds now is what typing is measured against. @param {Event} e */
function wentIn(e) {
  const box = /** @type {Box | null} */ (e.target);
  if (box && box.matches && box.matches(BOXES) && box.closest(BLOCK)) heldBefore.set(box, box.value || '');
}
/** ...and leaves it: it has saved itself, and the page's sweep after the event goes by what is saved. When what
 * it saved is not what was typed, the press that left it returns nothing (clicked). @param {Event} e */
function left(e) {
  const box = /** @type {Box | null} */ (e.target);
  if (!box) return;
  const was = edited.get(box);
  if (was != null && !asTyped(was, box.value || '')) corrected = { block: box.closest(BLOCK), press: presses };
  edited.delete(box);
  heldBefore.delete(box);
}

/** A key typed in a box of a block on the list: it is edited, and the student's other box for the same comment
 * shows the same text. Then `then` hears of it. @param {Event} e
 * @param {(block: Element, card: Element) => void} then */
function typed(e, then) {
  const box = /** @type {Box | null} */ (e.target);
  const block = box && box.matches && box.matches(BOXES) ? box.closest(BLOCK) : null;
  const card = block && block.closest('#main .assess-card');
  if (!box || !block || !card) return;
  edited.set(box, box.value);
  if (box.classList.contains('rsg-overall-comment')) twins(card, box);
  if (!heldBefore.has(box)) heldBefore.set(box, box.defaultValue || '');
  then(block, card);
}

/** Listens on the page, once, from the first block that is drawn; `then` hears each key typed in a block's box.
 * @type {WeakSet<Document>} */
const wired = new WeakSet();
/** @param {(block: Element, card: Element) => void} then */
function wire(then) {
  if (wired.has(document)) return;
  wired.add(document);
  document.addEventListener('input', e => typed(e, then));
  document.addEventListener('focusin', wentIn);
  document.addEventListener('focusout', left);
  const count = () => presses++;
  document.addEventListener('pointerdown', count, true);
  document.addEventListener('keydown', count, true);
}

export const AssignBlockBoxes = { saveBoxes, slipped, typingIn, wire };
