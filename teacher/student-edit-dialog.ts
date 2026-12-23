// @ts-check
/* student-edit-dialog.js — the Edit Student dialog (name, school record,
   contact, language support, designations). Moved from teacher/page-student.js
   on 2026-11-12. PageStudent hands over its class, student and redraw through
   configure() whenever they change. */
import { SidebarKeep } from './sidebar-keep.ts';
import { esc } from '../shared/html.ts';

export type StudentEditDialogOverlay = HTMLDivElement & {
  dataset: { cid: string; sid: string };
  _onSaved: (() => void) | null;
  _opener: Element | null;
  _dirty: boolean;
  _guardianEmails: string[];
  _escHandler: (e: KeyboardEvent) => void;
};
export const StudentEditDialog = (function () {
  'use strict';

  /* Handed over by PageStudent (configure). */
  var activeCourse: string;
  var studentId: string;
  var _render = null as unknown as () => void; // set by configure(), which PageStudent calls before any Edit Student press
  function configure(opts: { activeCourse: string; studentId: string; render: () => void }) {
    activeCourse = opts.activeCourse;
    studentId = opts.studentId;
    _render = opts.render;
  }
  function render() {
    return _render();
  }

  /* ── Edit Student Modal ─────────────────────────────────── */
  /* The dialog for this page's student, or for another page's (the Term
     Questionnaire's Edit Student icon): `cid` and `sid` name the student
     and `onSaved` runs after a save in place of this page's redraw. The
     dialog handles its own buttons, so it works on any page. */
  function openEditStudent(cidArg: string, sidArg: string, onSaved: () => void) {
    var cid = cidArg || activeCourse;
    var sid = sidArg || studentId;
    const st = getStudents(cid).find((s: FvStudent) => s.id === sid);
    if (!st) return;

    var overlay = document.createElement('div') as StudentEditDialogOverlay;
    overlay.className = 'edit-modal-overlay';
    overlay.id = 'edit-modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'edit-modal-heading');
    overlay.dataset.cid = cid;
    overlay.dataset.sid = sid;
    overlay._onSaved = typeof onSaved === 'function' ? onSaved : null;
    // Focus goes back where it came from when the dialog closes.
    overlay._opener = document.activeElement;
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) return _dismissEditStudent();
      var el = (
        (e.target as Element).closest ? (e.target as Element).closest('[data-action]') : null
      ) as HTMLElement | null;
      if (!el) return;
      var action = el.dataset.action;
      if (action === 'closeEditStudent') closeEditStudent();
      else if (action === 'saveEditStudent') saveEditStudent();
      else if (action === 'toggleEditDesig') {
        el.setAttribute('aria-pressed', String(el.getAttribute('aria-pressed') !== 'true'));
        overlay._dirty = true;
      } else return;
      e.preventDefault();
      e.stopPropagation();
    });

    // A field: label over a 44 px box; `extra` is the input's other attributes.
    function field(id: string, label: string, value: string | undefined, extra?: string, tail?: string) {
      return (
        '<div class="es-field"><label class="es-label" for="' +
        id +
        '">' +
        label +
        '</label><input class="es-input" id="' +
        id +
        '" value="' +
        esc(value || '') +
        '"' +
        (extra || '') +
        '>' +
        (tail || '') +
        '</div>'
      );
    }
    // A designation or support flag as a row that turns blue when chosen.
    function toggles(map: Record<string, { name: string; desc?: string }>) {
      return Object.entries(map)
        .map(function (e) {
          var on = (st.designations || []).indexOf(e[0]) >= 0;
          return (
            '<button type="button" class="es-toggle" data-action="toggleEditDesig" data-code="' +
            e[0] +
            '" aria-pressed="' +
            on +
            '" title="' +
            esc(e[1].desc || '') +
            '"><span class="es-code">' +
            e[0] +
            '</span><span>' +
            esc(e[1].name) +
            '</span></button>'
          );
        })
        .join('');
    }
    var emailHint = ' type="email" placeholder="No email on file"';
    var errLine = function (id: string, text: string) {
      return '<div class="es-err" id="' + id + '-err" hidden>' + text + '</div>';
    };
    var badEmail = 'Enter an email address, or leave it blank.';

    // html-safe: student fields and descriptions are escaped; labels, codes and SUPPORT_FLAGS / BC_DESIGNATIONS keys are fixed.
    overlay.innerHTML =
      '<div class="edit-modal es-modal">' +
      '<div class="es-head"><h2 class="edit-modal-title" id="edit-modal-heading">Edit Student</h2>' +
      '<div class="es-sub">' +
      esc(fullName(st)) +
      '</div></div>' +
      '<div class="es-cols"><div class="es-col">' +
      '<section class="es-sec"><h3 class="es-h">Name</h3>' +
      field(
        'edit-first',
        'First Name <span class="es-req">(Required)</span>',
        st.firstName,
        ' aria-required="true" aria-describedby="edit-first-err"',
        errLine('edit-first', 'Enter a first name.'),
      ) +
      field('edit-last', 'Last Name', st.lastName) +
      '<div class="es-row">' +
      field('edit-pref', 'Preferred Name', st.preferred) +
      '<div class="es-field"><label class="es-label" for="edit-pro">Pronouns</label><select class="es-input" id="edit-pro">' +
      '<option value="">Not Set</option>' +
      // Pronouns typed in the roster that aren't in the list stay a choice.
      PRONOUNS_OPTIONS.concat(!st.pronouns || PRONOUNS_OPTIONS.includes(st.pronouns) ? [] : st.pronouns)
        .map(pr => '<option' + (pr === st.pronouns ? ' selected' : '') + '>' + esc(pr) + '</option>')
        .join('') +
      '</select></div></div></section>' +
      '<section class="es-sec"><h3 class="es-h">School Record</h3><div class="es-row">' +
      field('edit-num', 'Student Number', st.studentNumber) +
      field('edit-dob', 'Date of Birth', st.dateOfBirth, ' type="date"') +
      '</div></section>' +
      '<section class="es-sec"><h3 class="es-h">Contact</h3>' +
      field(
        'edit-email',
        'Student Email',
        st.email,
        emailHint + ' aria-describedby="edit-email-err"',
        errLine('edit-email', badEmail),
      ) +
      field(
        'edit-g0',
        'Parent Email',
        '',
        emailHint + ' aria-describedby="edit-g0-err"',
        errLine('edit-g0', badEmail),
      ) +
      field(
        'edit-g1',
        'Parent Email 2',
        '',
        emailHint + ' aria-describedby="edit-g1-err"',
        errLine('edit-g1', badEmail),
      ) +
      '</section>' +
      '<section class="es-sec"><h3 class="es-h">Language Support</h3><div class="es-list" role="group" aria-label="Language Support">' +
      toggles(SUPPORT_FLAGS) +
      '</div></section>' +
      '</div>' +
      '<section class="es-sec"><h3 class="es-h">Designations</h3><div class="es-hint">Ministry designations. Tap each that applies.</div>' +
      '<div class="es-list" role="group" aria-label="Designations">' +
      toggles(BC_DESIGNATIONS) +
      '</div></section>' +
      '</div>' +
      '<div class="edit-modal-actions">' +
      '<button class="es-cancel" data-action="closeEditStudent">Cancel</button>' +
      '<button class="btn-primary" data-action="saveEditStudent">Save</button>' +
      '</div>' +
      '</div>';

    // Parent emails come from the class's guardians, loaded once per class.
    overlay._guardianEmails = ['', ''];
    if (window.DashClassManager && DashClassManager.guardianEmails) {
      DashClassManager.guardianEmails(cid, st.id).then(function (emails: string[]) {
        // A dialog closed before the load came back must not fill the
        // next student's boxes (they share the same ids).
        if (!overlay.isConnected) return;
        overlay._guardianEmails = emails;
        ['edit-g0', 'edit-g1'].forEach(function (id, i) {
          var inp = overlay.querySelector('#' + id) as HTMLInputElement | null;
          if (inp && !inp.value && document.activeElement !== inp) inp.value = emails[i];
        });
      });
    }

    // Anything typed or picked counts as a change Escape mustn't lose.
    overlay._dirty = false;
    var markDirty = function () {
      overlay._dirty = true;
    };
    overlay.addEventListener('input', markDirty);
    overlay.addEventListener('change', markDirty);

    document.body.appendChild(overlay);
    (document.getElementById('edit-first') as HTMLElement).focus();
    overlay._escHandler = function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        return _dismissEditStudent();
      }
      // Enter in a box saves, as in any form.
      if (
        e.key === 'Enter' &&
        !e.isComposing &&
        e.target &&
        (e.target as Element).tagName === 'INPUT' &&
        overlay.contains(e.target as Node)
      ) {
        e.preventDefault();
        return saveEditStudent();
      }
      // Focus stays inside the dialog while it is open.
      if (e.key === 'Tab') return _trapEditFocus(overlay, e);
    };
    document.addEventListener('keydown', overlay._escHandler);
  }

  function _trapEditFocus(overlay: HTMLElement, e: KeyboardEvent) {
    var boxes = Array.from(
      overlay.querySelectorAll('input, select, textarea, button') as NodeListOf<HTMLInputElement>,
    ).filter(function (el) {
      return !el.disabled && el.getAttribute('tabindex') !== '-1';
    });
    if (!boxes.length) return;
    var first = boxes[0];
    var last = boxes[boxes.length - 1];
    var inside = overlay.contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === first || !inside)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
      e.preventDefault();
      first.focus();
    }
  }

  // Marks a field as needing a fix: a red edge and the line under it, until
  // it is typed in.
  function _editFieldError(el: HTMLInputElement) {
    var msg = document.getElementById(el.id + '-err');
    el.classList.add('es-bad');
    el.setAttribute('aria-invalid', 'true');
    if (msg) msg.hidden = false;
    el.oninput = function () {
      el.classList.remove('es-bad');
      el.removeAttribute('aria-invalid');
      if (msg) msg.hidden = true;
    };
    el.focus();
  }

  /* Escape or a click outside: closes, and changes not saved can be got
     back with Undo, which opens the dialog again as it was. */
  function _dismissEditStudent() {
    // The guard that follows is the whole check; the cast keeps `overlay` non-null inside the callbacks below.
    var overlay = document.getElementById('edit-modal-overlay') as StudentEditDialogOverlay;
    if (!overlay) return;
    var changed = overlay._dirty;
    closeEditStudent();
    if (!changed || typeof showUndoToast !== 'function') return;
    var st = getStudents(overlay.dataset.cid).find(function (s: FvStudent) {
      return s.id === overlay.dataset.sid;
    });
    showUndoToast('Changes to ' + (st ? displayNameFirst(st) : 'the student') + ' not saved', function () {
      if (document.getElementById('edit-modal-overlay')) return;
      overlay._opener = document.activeElement;
      document.body.appendChild(overlay);
      document.addEventListener('keydown', overlay._escHandler);
      var first = overlay.querySelector('#edit-first') as HTMLElement | null;
      if (first) first.focus();
    });
  }

  function closeEditStudent() {
    var overlay = document.getElementById('edit-modal-overlay') as StudentEditDialogOverlay | null;
    if (overlay) {
      if (overlay._escHandler) document.removeEventListener('keydown', overlay._escHandler);
      overlay.remove();
      _focusEditOpener(overlay._opener);
    }
  }

  // The button that opened the dialog, or this page's Edit Student after a
  // redraw replaced it.
  function _focusEditOpener(opener: Element | null | undefined) {
    var target =
      opener && opener.isConnected && opener !== document.body
        ? opener
        : document.querySelector('[data-action="openEditStudent"]');
    if (target && (target as HTMLElement).focus) (target as HTMLElement).focus();
  }

  function saveEditStudent() {
    // The guard that follows is the whole check; the cast keeps `overlay` non-null inside the callbacks below.
    var overlay = document.getElementById('edit-modal-overlay') as StudentEditDialogOverlay;
    if (!overlay) return;
    var cid = overlay.dataset.cid || activeCourse;
    var sid = overlay.dataset.sid || studentId;
    var firstEl = document.getElementById('edit-first') as HTMLInputElement;
    var firstName = (firstEl.value || '').trim();
    if (!firstName) return _editFieldError(firstEl);
    var bad = ['edit-email', 'edit-g0', 'edit-g1']
      .map(function (id) {
        return document.getElementById(id) as HTMLInputElement;
      })
      .find(function (el) {
        return el.value.trim() && !el.checkValidity();
      });
    if (bad) return _editFieldError(bad);
    // prettier-ignore
    var lastName = (((document.getElementById('edit-last') as HTMLInputElement)).value || '').trim();
    // prettier-ignore
    var preferred = (((document.getElementById('edit-pref') as HTMLInputElement)).value || '').trim();
    // prettier-ignore
    var pronouns = (((document.getElementById('edit-pro') as HTMLInputElement)).value || '').trim();
    // prettier-ignore
    var studentNumber = (((document.getElementById('edit-num') as HTMLInputElement)).value || '').trim();
    // prettier-ignore
    var email = (((document.getElementById('edit-email') as HTMLInputElement)).value || '').trim();
    // prettier-ignore
    var dateOfBirth = (((document.getElementById('edit-dob') as HTMLInputElement)).value || '').trim();
    var designations = Array.from(document.querySelectorAll('#edit-modal-overlay .es-toggle[aria-pressed="true"]')).map(
      function (btn) {
        return (btn as HTMLElement).dataset.code as string;
      },
    );
    var parentEmails = ['edit-g0', 'edit-g1'].map(function (id) {
      return (document.getElementById(id) as HTMLInputElement).value.trim();
    });

    var students = getStudents(cid);
    var st = students.find(function (s: FvStudent) {
      return s.id === sid;
    });
    if (!st) return;

    st.firstName = firstName;
    st.lastName = lastName;
    st.preferred = preferred;
    st.pronouns = pronouns;
    st.studentNumber = studentNumber;
    st.email = email;
    st.dateOfBirth = dateOfBirth;
    st.designations = designations;
    delete st.designation;
    st.sortName = ((lastName || '') + ' ' + firstName).trim();

    saveStudents(cid, students);
    // Second first: clearing the first parent moves the second up a place.
    if (window.DashClassManager && DashClassManager.saveGuardianEmail) {
      [1, 0].forEach(function (i) {
        if (parentEmails[i] !== overlay._guardianEmails[i])
          DashClassManager.saveGuardianEmail(cid, sid, i, parentEmails[i]);
      });
    }
    var onSaved = overlay._onSaved;
    var opener = overlay._opener;
    closeEditStudent();
    if (onSaved) {
      onSaved();
      return _focusEditOpener(opener);
    }
    // Re-render sidebar with updated name
    SidebarKeep.draw(renderSidebar(activeCourse, studentId, 'PageStudent.switchStudent'));
    render();
    _focusEditOpener(opener);
  }

  return {
    configure: configure,
    openEditStudent: openEditStudent,
    closeEditStudent: closeEditStudent,
  };
})();

window.StudentEditDialog = StudentEditDialog; // bridge until the classic files that read it import it
