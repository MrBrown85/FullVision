// @ts-check
/* bulletins-edit.js — Edit and Delete on the phone's bulletins (teacher-mobile/tab-bulletins.js wires them).

   Teachers wrote a bulletin on the phone, saw a mistake and could not fix it: Delete sat at the foot of the Seen
   sheet, and there was no Edit (Dec 9 2026). Now a ⋯ under each sent bulletin opens an action sheet, as the Grade
   tab's row menu is drawn: Edit, then for a reminder Pin or Unpin and Share (as the desktop's ⋯ has them), then Delete
   This Bulletin. Edit opens Write a Bulletin on that bulletin as the
   desktop's Edit opens its box (teacher/page-bulletins.js _edit): its words, link, Stays Pinned Until (while it is
   pinned), Linked To and Let Students React can change; its kind and its files cannot (edit_bulletin takes neither).
   Delete asks first, as before. A bulletin still on this phone has Take It Back instead, so no ⋯. */
import type { BulletinDraft } from './bulletins-write.ts';

/** A draft filled from a sent bulletin: it also says which one and which of its own files come off at Save. */
export interface BulletinEditDraft extends BulletinDraft {
  editId: string;
  removed: string[];
}

/** An Edit that is open (or kept): the class, the bulletin and its draft. */
interface BulletinEditing {
  cid: string;
  id: string;
  d: BulletinEditDraft;
}

/** tab-bulletins.ts's own parts, given once through use(). */
interface BulletinsEditHost {
  cid: () => string;
  bulletinOf: (cid: string, id: string) => Bulletin | null;
  readWrite: () => void;
  drawWrite: () => void;
  drawFeed: () => void;
  asDraft: (d: BulletinDraft) => Record<string, string | boolean>;
  notes: Record<string, string>;
}

export const MBulletinsEdit = (function () {
  'use strict';
  const W = window;
  const esc: (s: string) => string = W.MComponents.esc;

  // In a 24-unit box, as the Grade tab's row menu draws its icons.
  const ICONS = {
    pencil: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/>',
    pin: '<path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 13v7"/>',
    share: '<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7h14v-7"/>',
  };
  const DOTS =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';

  /** The ⋯ under a sent bulletin. html-safe: the id goes through esc.*/
  function moreButton(b: Bulletin) {
    return (
      '<button type="button" class="m-bulletin-more" data-m-bulletin="more" data-id="' +
      esc(String(b.id)) +
      '" aria-label="Edit or Delete This Bulletin">' +
      DOTS +
      '</button>'
    );
  }

  /** What the sheet calls the bulletin: its first words, else its kind. Pure.*/
  function name(b: Bulletin) {
    const words = String((b && b.body) || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (words) return words.length > 60 ? words.slice(0, 59).trim() + '…' : words;
    return W.MBulletinsModel.kindLabel(b);
  }

  function item(what: string, id: string, label: string, icon: keyof typeof ICONS, danger?: boolean) {
    return (
      '<button type="button" class="m-tg-menu-item m-bulletin-menu-item' +
      (danger ? ' is-danger' : '') +
      '" data-m-bulletin="' +
      what +
      '" data-id="' +
      esc(id) +
      '"><span class="m-tg-menu-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      ICONS[icon] +
      '</svg></span><span class="m-tg-menu-text"><span class="m-tg-menu-title">' +
      esc(label) +
      '</span></span></button>'
    );
  }

  /** What Share hands the phone's share sheet: the words, then the link (with its name). Pure.*/
  function shareText(b: Bulletin) {
    const link = b && b.link_url ? (b.link_title ? b.link_title + ': ' : '') + b.link_url : '';
    return [String((b && b.body) || '').trim(), link].filter(s => !!s).join('\n');
  }

  /** The action sheet: the bulletin's name, Edit, Delete This Bulletin, then Cancel on a card of its own.
   * html-safe: every word goes through esc.*/
  function menuHtml(b: Bulletin) {
    const id = String(b.id);
    return (
      '<div class="m-tg-menu m-tg-action m-bulletin-menu" role="dialog" aria-label="' +
      esc(name(b)) +
      '"><div class="m-tg-action-card"><div class="m-tg-menu-head"><div class="m-tg-menu-name">' +
      esc(name(b)) +
      '</div></div>' +
      item('edit', id, 'Edit', 'pencil') +
      // A reminder's pin is the amber bar on every student's page, as on the desktop's ⋯ (Colin, Dec 9 2026).
      (b.kind === 'reminder' ? item('pin', id, b.pinned ? 'Unpin' : 'Pin', 'pin') : '') +
      (b.kind === 'reminder' && shareText(b) ? item('share', id, 'Share', 'share') : '') +
      item('delete', id, 'Delete This Bulletin', 'trash', true) +
      '</div><button type="button" class="m-tg-menu-cancel" data-m-bulletin="close">Cancel</button></div>'
    );
  }

  /** Write a Bulletin's draft, filled from a sent bulletin. Pure.*/
  function draftOf(b: Bulletin) {
    return {
      editId: String(b.id),
      kind: b.kind === 'reminder' ? 'reminder' : 'announcement',
      body: String(b.body || ''),
      // Stays Pinned Until is offered only while it is pinned, as on the desktop.
      until: b.pinned ? String(b.pinned_until || '') : '',
      assessmentId: String(b.assessment_id || ''),
      linkOn: !!b.link_url,
      linkUrl: String(b.link_url || ''),
      linkTitle: String(b.link_title || ''),
      reactions: b.reactions_on === true,
      files: [], // new files, added in Edit
      removed: [], // the bulletin's own files taken off, until Save
      msg: '',
      busy: false,
    };
  }

  /**
   * What an edit sends: only what changed, as the desktop's _editPatch. Pure.
   **/
  function patchOf(d: BulletinDraft, b: Bulletin) {
    return W.bulletinEditPatch(d, b); // shared/data-bulletin-files.js: its kind too
  }

  /**
   * The bulletin's files still kept. Pure.
   **/
  function keptFiles(b: Bulletin | null, removed?: string[]) {
    return ((b && b.files) || []).filter((f) => (removed || []).indexOf(f.id) < 0);
  }

  /** The bulletin's kept files, each with Remove (taken off at Save). html-safe: titles go through esc.
   **/
  function filesHtml(b: Bulletin, removed?: string[]) {
    return keptFiles(b, removed)
      .map(function (f) {
        const n = Number(f.page_count) || 1;
        return (
          '<div class="m-bulletin-file-row"><span>' +
          esc(
            (f.kind === 'pdf' ? 'PDF · ' : 'Photo · ') +
              (f.title || (f.kind === 'pdf' ? 'PDF' : 'Photo')) +
              ' · ' +
              n +
              (n === 1 ? ' Page' : ' Pages'),
          ) +
          '</span><button type="button" class="m-bulletin-text-btn" data-m-bulletin="drop-kept" data-id="' +
          esc(String(f.id)) +
          '">Remove</button></div>'
        );
      })
      .join('');
  }

  /* ── The sheet and Save ─────────────────────────────────────── */

  let editing: BulletinEditing | null = null; // Edit, while its sheet is open: the bulletin and its draft (never the new bulletin's)
  const kept: Record<string, BulletinEditDraft> = {}; // bulletin id → an edit that was not saved, back in the box when Edit opens again
  let host: BulletinsEditHost | null = null; // tab-bulletins.js: cid(), bulletinOf(cid, id), readWrite(), drawWrite(), drawFeed(), asDraft(d), notes

  /** The edit open in class cid, or null.*/
  function current(cid: string) {
    return editing && editing.cid === cid ? editing : null;
  }

  /** No edit open any more; with `close`, its sheet goes too. */
  function stop(close?: boolean) {
    editing = null;
    if (close) W.MComponents.dismissSheet();
  }

  /** The action sheet under a sent bulletin's ⋯.*/
  function openMore(id: string) {
    const b = host!.bulletinOf(host!.cid(), id);
    if (!b || b.waiting) return;
    // html-safe: menuHtml escapes every word.
    W.MComponents.presentSheet(menuHtml(b), { action: true });
  }

  /** Write a Bulletin on a sent bulletin; an edit that was not saved comes back into it.*/
  function openEdit(id: string) {
    const cid = host!.cid();
    const b = host!.bulletinOf(cid, id);
    if (!cid || !b || b.waiting) return;
    // Kept until it is saved, so Cancel loses nothing.
    const ed = (editing = { cid: cid, id: id, d: kept[id] || draftOf(b) });
    W.MComponents.presentSheet('<div class="m-bulletin-sheet m-bulletin-write" id="m-bulletin-write"></div>', {
      onClose: () => editing === ed && stop(),
    });
    host!.drawWrite();
    const words = document.getElementById('m-bulletin-words') as HTMLTextAreaElement | null;
    if (!words) return;
    words.focus({ preventScroll: true });
    words.setSelectionRange(words.value.length, words.value.length);
  }

  /**
   * A sentence in the sheet when the edit cannot be saved as it is, or ''.
   **/
  function problemOf(d: BulletinEditDraft, b: Bulletin) {
    const files = keptFiles(b, d.removed)
      .map((f) => ({ pages: Number(f.page_count) || 1 }))
      .concat(d.files.map((f) => ({ pages: f.pages.length })));
    return W.bulletinDraftProblem(Object.assign({}, host!.asDraft(d), { files: files }));
  }

  /**
   * Save sends only what changed. The sheet closes at once and the feed shows the change (it waits in the outbox
   * with no connection, as Delete does); one refused puts its sentence on the bubble, and the edit back in the box
   * for the next Edit.
   */
  function save() {
    host!.readWrite();
    const ed = editing;
    if (!ed) return Promise.resolve();
    const b = host!.bulletinOf(ed.cid, ed.id);
    const patch = b ? patchOf(ed.d, b) : {};
    const files = ed.d.files.length + ed.d.removed.length > 0;
    const changed = !!b && (Object.keys(patch).length > 0 || files);
    const problem = changed ? problemOf(ed.d, b) : '';
    if (problem || ed.d.busy) {
      ed.d.msg = problem || ed.d.msg;
      return Promise.resolve(host!.drawWrite());
    }
    if (changed && files) return saveFiles(ed, patch);
    stop(true);
    delete kept[ed.id];
    delete host!.notes[ed.id];
    if (!changed) return Promise.resolve(host!.drawFeed());
    return Promise.resolve(W.editBulletin(ed.cid, ed.id, patch)).then(function (out) {
      if (out && !out.ok && !out.gone) {
        ed.d.msg = ('Your edit was not saved. ' + (out.message || '')).trim();
        kept[ed.id] = ed.d;
        host!.notes[ed.id] = ed.d.msg;
      }
      if (ed.cid === host!.cid()) host!.drawFeed();
      return out;
    });
  }

  /**
   * Save with a file added or taken off: it needs a connection, so the sheet stays (Save greyed) until the server
   * has it all, then closes; a refusal or no connection says so in the sheet, with the edit kept.
   **/
  function saveFiles(ed: BulletinEditing, patch: Record<string, any>) {
    const d = ed.d;
    d.busy = true;
    d.msg = '';
    host!.drawWrite();
    const adds = d.files.map((f) => ({ kind: f.kind, title: f.title, pages: f.pages }));
    return Promise.resolve(W.saveBulletinChanges(ed.cid, ed.id, patch, adds, d.removed.slice())).then(out => {
      d.busy = false;
      if (out && out.ok) {
        if (editing === ed) stop(true);
        delete kept[ed.id];
        delete host!.notes[ed.id];
      } else d.msg = (out && out.message) || 'Your edit was not saved. Try again.';
      if (editing === ed) host!.drawWrite();
      if (ed.cid === host!.cid()) host!.drawFeed();
      return out;
    });
  }

  /**
   * Pin or Unpin, from ⋯: the students' amber bar goes up or comes down at once. Pinned again, it shows on this
   * phone too, even if its tick was pressed here; a refusal says so on the bubble.
   **/
  function pin(id: string) {
    const cid = host!.cid();
    const b = host!.bulletinOf(cid, id);
    W.MComponents.dismissSheet();
    if (!b || b.waiting || b.kind !== 'reminder') return Promise.resolve();
    const on = !b.pinned;
    if (on) W.MBulletinPinDone.forget(id);
    delete host!.notes[id];
    return Promise.resolve(W.setBulletinPinned(cid, id, on)).then(function (out) {
      if (out && !out.ok && !out.gone)
        host!.notes[id] = out.message || (on ? 'It could not be pinned.' : 'It could not be unpinned.');
      if (cid === host!.cid()) host!.drawFeed();
      return out;
    });
  }

  /** Share: the phone's share sheet (Teams, Mail, Messages); where there is none, copied. Nothing is sent from here.*/
  function share(id: string) {
    const b = host!.bulletinOf(host!.cid(), id);
    const text = b ? shareText(b) : '';
    W.MComponents.dismissSheet();
    if (!text) return;
    if (navigator.share) return void navigator.share({ title: 'Reminder', text: text }).catch(() => {});
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(() => W.MComponents.showToast('Copied', { low: true }));
  }

  /** Remove on one of the bulletin's own files: marked, taken off at Save.*/
  function dropKept(fileId: string) {
    host!.readWrite();
    if (!editing || editing.d.busy) return;
    editing.d.removed.push(fileId);
    host!.drawWrite();
  }

  /** tab-bulletins.js's own parts, given once.*/
  function use(h: BulletinsEditHost) {
    host = h;
  }

  // ⋯, Edit and Save: their taps are handled here (tab-bulletins.js's _onClick passes over them).
  document.addEventListener('click', e => {
    const el = e.target instanceof Element ? e.target.closest('[data-m-bulletin]') : null;
    if (!el || !host || (el as HTMLButtonElement).disabled) return;
    const what = el.getAttribute('data-m-bulletin');
    const id = el.getAttribute('data-id') || '';
    if (what === 'more') openMore(id);
    else if (what === 'edit') openEdit(id);
    else if (what === 'save') save();
    else if (what === 'pin') pin(id);
    else if (what === 'drop-kept') dropKept(id);
    else if (what === 'share') share(id);
  });

  return {
    use: use,
    current: current,
    stop: stop,
    openMore: openMore,
    openEdit: openEdit,
    save: save,
    pin: pin,
    share: share,
    shareText: shareText,
    moreButton: moreButton,
    menuHtml: menuHtml,
    draftOf: draftOf,
    patchOf: patchOf,
    filesHtml: filesHtml,
    keptFiles: keptFiles,
    name: name,
  };
})();

window.MBulletinsEdit = MBulletinsEdit; // bridge until the classic files that read it import it
