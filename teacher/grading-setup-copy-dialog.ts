// @ts-check
/* grading-setup-copy-dialog.js — Copy Grading Setup's two dialogs, drawn like
   the rest of Class Settings (docs/DECISIONS.md, "Points and Proficiency
   locks until Edit"; Colin, 2026-11-27: "it should match the fullvision menu
   aesthetic elsewhere on the page").

   What to copy, and which classes, are one-line rows in the app's own list
   (cm-method-list) with a switch at the right, tinted when on; Import From
   Another Class picks its source from the same kind of list, one round
   button at a time. A small picture of each class's markers sits on its row,
   and before → after pictures on each class in the check step. The picture
   is decoration, named by its label; the class's name is always on its row.

   It adds openDialog to GradingSetupCopy (grading-setup-copy.js plans and
   applies the copy and draws the check step, with this file's pictures). The
   dialog is AssessmentCopy.dialog, given the class gsc-dialog for this look;
   other dialogs built on it keep theirs. Every behaviour the dialog had
   stays: same-course classes first, Import, the greyed Categories row when
   the source has none. */
import { esc } from '../shared/html.ts';

export const GradingSetupCopyDialog = (function () {
  'use strict';

  var G = (window as any).GradingSetupCopy; // any: GradingSetupCopy plus the openDialog this file adds; typed, three reads of its results fail here (calcMethod is any in its shape)
  var M = CmPtsModel;

  // A picture of a class's markers: the four bands, a tick for every step.
  // html-safe: fixed markup and numbers from the scale
  function miniHtml(scale: ReturnType<typeof getGradingScale>) {
    var at = M.starts(scale);
    var cuts = [0, at[2], at[3], at[4], 100];
    var bands = [1, 2, 3, 4]
      .map(function (l) {
        return '<span class="gsc-mini-band lv-' + l + '" style="width:' + (cuts[l] - cuts[l - 1]) + '%"></span>';
      })
      .join('');
    var ticks = M.values(scale)
      .map(function (v, i) {
        return (
          '<span class="gsc-mini-tick lv-' + COUNTS_AS_STEPS[i].key.charAt(0) + '" style="left:' + v + '%"></span>'
        );
      })
      .join('');
    return '<span class="gsc-mini-bands">' + bands + '</span>' + ticks;
  }
  // A picture drawn at once, with its name.
  function mini(scale: ReturnType<typeof getGradingScale>, label: string) {
    return '<span class="gsc-mini" role="img" aria-label="' + esc(label) + '">' + miniHtml(scale) + '</span>';
  }
  // Fills a slot a row reserved (a class not loaded yet has no markers to show).
  function fillMini(slot: Element | null, scale: ReturnType<typeof getGradingScale>, label: string) {
    if (!slot) return;
    slot.innerHTML = miniHtml(scale);
    slot.setAttribute('role', 'img');
    slot.setAttribute('aria-label', label);
  }

  /* One row: a label (and a line after it), a picture, a switch. */
  // html-safe: ids, names and descriptions through esc; the picture is built here
  function row(o: import('../types/strict/L1-16').GscRowOpts) {
    return (
      '<div class="cm-method gsc-row' +
      (o.on ? ' active' : '') +
      (o.off ? ' is-off' : '') +
      '"><span class="gsc-row-text"><span class="cm-method-name">' +
      esc(o.name) +
      '</span>' +
      (o.desc ? '<span class="cm-method-desc">' + esc(o.desc) + '</span>' : '') +
      '</span>' +
      (o.pic || '') +
      '<button type="button" class="rb-switch" role="switch" aria-checked="' +
      !!o.on +
      '" aria-label="' +
      esc(o.name) +
      '" ' +
      o.attr +
      (o.off ? ' disabled' : '') +
      '><span></span></button></div>'
    );
  }

  // html-safe: group keys and labels are constants; class names and summaries through esc
  function groupsHtml(srcCid: string, only: string | null, kept: Record<string, boolean> | null) {
    var src = G.describeSource(srcCid);
    return G.GROUPS.map(function (g: { key: string; label: string; on?: boolean }) {
      var noCats = g.key === 'categories' && !src.categories;
      var on = !noCats && (kept ? !!kept[g.key] : only ? g.key === only : g.on);
      return row({
        name: g.label,
        desc: noCats ? 'none in ' + G.className(srcCid) : src[g.key],
        pic: g.key === 'gradingScale' ? '<span class="gsc-mini" data-gsc-mini="scale"></span>' : '',
        on: on,
        off: noCats,
        attr: 'data-gsc-group="' + g.key + '"',
      });
    }).join('');
  }

  function readGroups(root: HTMLElement) {
    var groups = {} as Record<string, boolean>;
    (root.querySelectorAll('[data-gsc-group][aria-checked="true"]') as NodeListOf<HTMLElement>).forEach(function (b) {
      groups[b.dataset.gscGroup as string] = true;
    });
    return groups;
  }
  function readDsts(root: HTMLElement) {
    return Array.prototype.map.call(root.querySelectorAll('[data-gsc-dst][aria-checked="true"]'), function (b) {
      return b.dataset.gscDst;
    });
  }

  // The classes to copy into, as rows with a switch: the same course first.
  // html-safe: class ids and names through esc
  function classRows(targets: { sameCourse: AcRow[]; other: AcRow[] }) {
    function one(c: AcRow) {
      return row({
        name: c.name,
        pic: '<span class="gsc-mini" data-gsc-mini="' + esc(c.id) + '"></span>',
        on: false,
        attr: 'data-gsc-dst="' + esc(c.id) + '"',
      });
    }
    var out = targets.sameCourse.map(one);
    if (targets.sameCourse.length && targets.other.length) out.push('<div class="gsc-subhead">Other Classes</div>');
    return out.concat(targets.other.map(one)).join('');
  }

  // The class to import from, one round button at a time (the app's own radio rows).
  // html-safe: class ids and names through esc
  function sourceRows(all: AcRow[], chosen: string | undefined) {
    return all
      .map(function (c) {
        var on = c.id === chosen;
        return (
          '<button type="button" class="cm-method gsc-row' +
          (on ? ' active' : '') +
          '" role="radio" aria-checked="' +
          on +
          '" tabindex="' +
          (on ? '0' : '-1') +
          '" data-gsc-from="' +
          esc(c.id) +
          '"><span class="cm-method-dot" aria-hidden="true"></span><span class="gsc-row-text"><span class="cm-method-name">' +
          esc(c.name) +
          '</span></span><span class="gsc-mini" data-gsc-mini="' +
          esc(c.id) +
          '"></span></button>'
        );
      })
      .join('');
  }

  var DIALOG_HTML =
    '<div class="seg cm-seg gsc-mode" role="radiogroup" aria-label="Direction">' +
    '<button type="button" class="seg-btn cm-seg-btn" role="radio" data-gsc-mode="to">Copy to Other Classes</button>' +
    '<button type="button" class="seg-btn cm-seg-btn" role="radio" data-gsc-mode="from">Import From Another Class</button>' +
    '</div>' +
    '<div id="gsc-classes"></div>' +
    '<span class="cm-label gsc-label">What to Copy</span>' +
    '<div id="gsc-groups" class="cm-method-list"></div>';

  /* One open dialog: st = { cid, mode, only, from, targets, all }. */
  function srcOf(st: import('../types/strict/L1-16').GscDialogState) {
    return st.mode === 'to' ? st.cid : st.from;
  }

  // Review Changes waits for a class (or a source) and something to copy.
  function updateOk(root: HTMLElement, st: import('../types/strict/L1-16').GscDialogState) {
    var ok = root.querySelector('[data-copy-ok]') as HTMLButtonElement | null;
    if (!ok) return;
    var n = st.mode === 'from' ? 1 : readDsts(root).length;
    ok.disabled = !n || !Object.keys(readGroups(root)).length;
  }

  // The picture on each class's row, once the classes are loaded.
  function fillClassMinis(root: HTMLElement, st: import('../types/strict/L1-16').GscDialogState) {
    st.all.forEach(function (c) {
      fillMini(
        root.querySelector('[data-gsc-mini="' + CSS.escape(c.id) + '"]'),
        getGradingScale(c.id),
        c.name + '’s markers',
      );
    });
  }

  function fillGroups(root: HTMLElement, st: import('../types/strict/L1-16').GscDialogState) {
    var srcCid = srcOf(st);
    var box = root.querySelector('#gsc-groups') as HTMLElement;
    var kept = box.querySelector('[data-gsc-group]') ? readGroups(root) : null;
    box.textContent = 'Loading…';
    G.loadClass(srcCid).then(function () {
      if (srcOf(st) !== srcCid) return;
      box.innerHTML = groupsHtml(srcCid, st.only, kept);
      fillMini(
        box.querySelector('[data-gsc-mini="scale"]'),
        getGradingScale(srcCid),
        (st.mode === 'to' ? 'This class' : G.className(srcCid)) + '’s markers',
      );
      updateOk(root, st);
    });
  }

  function render(root: HTMLElement, st: import('../types/strict/L1-16').GscDialogState) {
    (root.querySelectorAll('[data-gsc-mode]') as NodeListOf<HTMLElement>).forEach(function (b) {
      var on = b.dataset.gscMode === st.mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', String(on));
    });
    var me = esc(G.className(st.cid));
    // html-safe: the class name through esc; the rows are built from escaped names
    (root.querySelector('#gsc-classes') as HTMLElement).innerHTML =
      '<span class="cm-label gsc-label">' +
      (st.mode === 'to' ? 'Copy ' + me + '’s Setup Into' : 'Import Into ' + me + ' From') +
      '</span><div class="cm-method-list"' +
      (st.mode === 'from' ? ' role="radiogroup" aria-label="Import from"' : '') +
      '>' +
      (st.mode === 'to' ? classRows(st.targets) : sourceRows(st.all, st.from)) +
      '</div>';
    fillClassMinis(root, st);
    Promise.all(
      st.all.map(function (c) {
        return G.loadClass(c.id);
      }),
    ).then(function () {
      fillClassMinis(root, st);
    });
    fillGroups(root, st);
    updateOk(root, st);
  }

  // A press on a source picks it.
  function pickSource(root: HTMLElement, st: import('../types/strict/L1-16').GscDialogState, src: HTMLElement) {
    st.from = src.dataset.gscFrom as string;
    root.querySelectorAll('[data-gsc-from]').forEach(function (b) {
      var on = b === src;
      b.setAttribute('aria-checked', String(on));
      b.setAttribute('tabindex', on ? '0' : '-1');
      b.classList.toggle('active', on);
    });
    fillGroups(root, st);
  }

  // Round buttons move with the arrow keys, as radios do: the next one is picked and takes the focus.
  function arrowSource(
    root: HTMLElement,
    st: import('../types/strict/L1-16').GscDialogState,
    e: import('../types/strict/L1-16').GscKeyEv,
  ) {
    var cur = e.target.closest && e.target.closest('[data-gsc-from]');
    var by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!cur || !by) return;
    var all = Array.prototype.slice.call(root.querySelectorAll('[data-gsc-from]'));
    var next = all[(all.indexOf(cur) + by + all.length) % all.length];
    e.preventDefault();
    pickSource(root, st, next);
    next.focus();
  }

  // A press on a row or its switch flips it; on a source, picks it; on a direction, turns the dialog round.
  function press(
    root: HTMLElement,
    st: import('../types/strict/L1-16').GscDialogState,
    e: import('../types/strict/L1-16').GscMouseEv,
  ) {
    var dir = (e.target.closest && e.target.closest('[data-gsc-mode]')) as HTMLElement | null;
    if (dir) {
      if (dir.dataset.gscMode !== st.mode) {
        st.mode = dir.dataset.gscMode as string;
        render(root, st);
      }
      return;
    }
    var src = (e.target.closest && e.target.closest('[data-gsc-from]')) as HTMLElement | null;
    if (src) return pickSource(root, st, src);
    var r = (e.target.closest && e.target.closest('.gsc-row')) as HTMLElement | null;
    var sw = (r && r.querySelector('.rb-switch')) as HTMLButtonElement | null;
    if (!sw || sw.disabled) return;
    var on = sw.getAttribute('aria-checked') !== 'true';
    sw.setAttribute('aria-checked', String(on));
    (r as HTMLElement).classList.toggle('active', on);
    updateOk(root, st);
  }

  // Review Changes: plan each class's copy, then show the check step.
  function reviewChanges(
    root: HTMLElement,
    st: import('../types/strict/L1-16').GscDialogState,
    onDone: ((dstCids: string[]) => void) | undefined,
  ) {
    var srcCid = srcOf(st);
    var dsts = st.mode === 'from' ? [st.cid] : readDsts(root);
    var groups = readGroups(root);
    if (!srcCid || !dsts.length || !Object.keys(groups).length) return false;
    Promise.all(dsts.map(G.loadClass)).then(function () {
      G.review(
        dsts.map(function (d) {
          return G.planSetup(srcCid, d, groups);
        }),
        onDone,
      );
    });
    return true;
  }

  /* opts: { mode: 'to' | 'from', only: group key, onDone(dstCids) }. */
  function openDialog(
    cid: string,
    opts: { mode?: string; only?: string; onDone?: (dstCids: string[]) => void } | undefined,
  ) {
    opts = opts || {};
    var targets = AssessmentCopy.copyTargets(cid);
    var all = targets.sameCourse.concat(targets.other);
    if (!all.length) {
      G.toast('You have no other classes to copy with.');
      return;
    }
    var st = {
      cid: cid,
      mode: opts.mode || 'to',
      only: opts.only || null,
      from: all[0].id,
      targets: targets,
      all: all,
    };
    var overlay = AssessmentCopy.dialog({
      title: st.only === 'categories' ? 'Copy Categories' : 'Copy Grading Setup',
      html: DIALOG_HTML,
      okLabel: 'Review Changes',
      onOpen: function (root) {
        root.classList.add('gsc-dialog');
        render(root, st);
        root.addEventListener('click', function (e) {
          press(root, st, e as import('../types/strict/L1-16').GscMouseEv);
        });
        root.addEventListener('keydown', function (e) {
          arrowSource(root, st, e as import('../types/strict/L1-16').GscKeyEv);
        });
      },
      onOk: function (root) {
        return reviewChanges(root, st, opts.onDone);
      },
    });
    // Land on the first class to pick; Review Changes waits for a choice.
    var first = overlay.querySelector('[data-gsc-dst], [data-gsc-from]');
    if (first && (first as HTMLElement).focus) (first as HTMLElement).focus();
    return overlay;
  }

  G.openDialog = openDialog;
  // Named, so the router can tell this file ran as well as grading-setup-copy.js (Router `needs`).
  return { openDialog: openDialog, mini: mini };
})();

window.GradingSetupCopyDialog = GradingSetupCopyDialog; // bridge until the classic files that read it import it
