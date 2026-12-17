// @ts-check
/* cm-import-pronouns.js — Class Settings › Import Roster: pronouns suggested
   by a Gender column, and what a file's row would change on a student
   already in the class.

   MyEd's Gender is the student's legal record, not their pronouns, so it only
   suggests: M he/him, F she/her, X they/them. A suggestion fills a student
   with no pronouns in the file, shows as a choice beside the name before
   anything is added, and never replaces pronouns already on file, on a first
   import or any later one. Gender itself is not kept. DECISIONS, "Pronouns
   suggested by MyEd's Gender". */
export const CmImportPronouns = (function () {
  'use strict';

  /** @type {Record<string, string>} */
  var FROM_GENDER = { m: 'he/him', male: 'he/him', f: 'she/her', female: 'she/her', x: 'they/them' };
  var CHOICES = ['he/him', 'she/her', 'they/them'];

  /* The fields a file can change on a matched student, with their names. */
  /** @type {Record<string, string>} */
  var LABELS = {
    preferred: 'Preferred Name',
    pronouns: 'Pronouns',
    studentNumber: 'Student Number',
    dateOfBirth: 'Date of Birth',
    email: 'Student Email',
  };

  /** @param {unknown} v */
  function fromGender(v) {
    return (
      FROM_GENDER[
        String(v || '')
          .trim()
          .toLowerCase()
      ] || ''
    );
  }

  /** Fills each read row that has no pronouns but a Gender the list knows,
     marked pronounsFromGender. A teacher's choice in the list (fixes, by the
     row's line) wins; 'none' leaves the student without pronouns.
     @param {import('../types/strict/L0-06').RosterImportRow[]} rows @param {Record<string, Record<string, string>> | undefined} fixes */
  function suggest(rows, fixes) {
    rows.forEach(function (p) {
      var guess = !p.pronouns && fromGender(p.gender);
      if (!guess) return;
      var chosen = ((fixes || {})[/** @type {number} */ (p.line)] || {}).pronouns;
      p.pronouns = chosen === 'none' ? '' : chosen || guess;
      Object.defineProperty(p, 'pronounsFromGender', { value: true, enumerable: false, writable: true });
    });
  }

  /** Whether a student already in the class takes field k from the row: a
     filled cell, except a Gender suggestion over pronouns already on file.
     @param {FvStudent} st @param {import('../types/strict/L0-06').RosterImportRow} p @param {string} k */
  function takes(st, p, k) {
    if (!p[k]) return false;
    return !(k === 'pronouns' && p.pronounsFromGender && st.pronouns);
  }

  /** What a matched row would change, as [{ label, from, to }]: a field the
     file fills and the roster has differently, a designation the student
     doesn't have yet, a parent email not on file. Blank cells change
     nothing. `knownEmails` are the student's guardian addresses.
     @param {FvStudent} st @param {import('../types/strict/L0-06').RosterImportRow} p @param {string[]} knownEmails */
  function changes(st, p, knownEmails) {
    var out = [];
    Object.keys(LABELS).forEach(function (k) {
      if (!takes(st, p, k) || String(p[k]) === String(st[k] || '')) return;
      var label = k === 'pronouns' && p.pronounsFromGender ? 'Pronouns From Gender' : LABELS[k];
      out.push({ label: label, from: st[k] || '', to: String(p[k]) });
    });
    var have = st.designations || [];
    var newCodes = (p.designations || []).filter(function (/** @type {string} */ c) {
      return have.indexOf(c) < 0;
    });
    if (newCodes.length) out.push({ label: 'Designations', from: '', to: '+ ' + newCodes.join(', '), add: true });
    var known = knownEmails.map(function (e) {
      return String(e || '').toLowerCase();
    });
    var newParents = (p.parentEmails || []).filter(function (/** @type {string} */ e) {
      return known.indexOf(e.toLowerCase()) < 0;
    });
    if (newParents.length)
      out.push({
        label: newParents.length === 1 ? 'Parent Email' : 'Parent Emails',
        from: '',
        to: '+ ' + newParents.join(', '),
        add: true,
      });
    return out;
  }

  /** The heading of a column in the first import's list: Pronouns is
     Pronouns From Gender when any student's came from it.
     @param {string[]} col @param {{ added: { row: import('../types/strict/L0-06').RosterImportRow }[] }} plan */
  function heading(col, plan) {
    var guessed =
      col[0] === 'pronouns' &&
      plan.added.some(function (a) {
        return a.row.pronounsFromGender;
      });
    return guessed ? 'Pronouns From Gender' : col[1];
  }

  /** A cell of the first import's list. A suggested pronoun is a choice the
     teacher can change before adding; anything else is its text.
     @param {import('../types/strict/L0-06').RosterImportRow} row @param {string} field @param {(s: string) => string} esc */
  function cell(row, field, esc) {
    if (field !== 'pronouns' || !row.pronounsFromGender) return esc(/** @type {string} */ (row[field] || ''));
    var now = row.pronouns || 'none';
    return (
      '<select class="cm-input cm-import-pron" data-action-change="cmImportFix" data-field="pronouns" data-line="' +
      esc(String(row.line)) +
      '" aria-label="' +
      esc('Pronouns for ' + ((row.firstName || '') + ' ' + (row.lastName || '')).trim()) +
      '">' +
      CHOICES.concat('none')
        .map(function (v) {
          return (
            '<option value="' +
            v +
            '"' +
            (v === now ? ' selected' : '') +
            '>' +
            (v === 'none' ? 'None' : v) +
            '</option>'
          );
        })
        .join('') +
      '</select>'
    );
  }

  return {
    LABELS: LABELS,
    fromGender: fromGender,
    suggest: suggest,
    takes: takes,
    changes: changes,
    heading: heading,
    cell: cell,
  };
})();

window.CmImportPronouns = CmImportPronouns; // bridge until the classic files that read it import it
