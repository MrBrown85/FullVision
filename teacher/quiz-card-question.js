// @ts-check
/* A quiz graded in its own card, By Question, and the overrides on one answer (Quiz Answers Board, slice G4;
   Overrides, Math10 and French9 of the board; docs/decisions/2026-12-05-quiz-grading-math.md, point 6).

   By Question: the questions down the left, one question's answers folded into rows on the right
   (teacher/quiz-card-groups.js); a row's points, Count As Right and Stop Counting, Back to the Key, one comment for
   everyone who gave it, Give Everyone Full Points and Drop This Question (each asks first). By Student: Change
   Points, Back to the Key and Doesn't Count on one answer. What a click writes is teacher/quiz-card-override.js's;
   the card's state and its redraw are teacher/quiz-card-grade.js's; the drawing is teacher/quiz-card-question-draw.js.
   Nothing here works out a grade. Dark until the quizCard build switch is on. */
window.QuizCardQuestion = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  /** @type {Record<string, { n: number, open: Record<string, boolean>, only: Record<string, boolean> }>} */
  const Z = {}; // aid → what this page has open on that card's By Question
  /** @type {string} */
  let lit = '';
  /** The clicks on a question's own rows and buttons; the rest are the card's. */
  const ROW_ACTS = ['full', 'drop', 'restore', 'accept', 'stop', 'back', 'toggle', 'pts'];

  /** @param {string} aid */
  const _z = aid => Z[aid] || (Z[aid] = { n: 0, open: {}, only: {} });
  /** @param {string} s */
  const _id = s => CSS.escape(s);

  /** What By Question draws for one card: the questions with their counts, and the one open, folded into rows.
   * @param {any} v the card's view (QuizCardGrade.read) */
  function read(v) {
    const m = v.m;
    const z = _z(m.aid);
    const qs = m.questions.filter((/** @type {any} */ q) => !q.archived_at);
    const at = Math.min(Math.max(z.n, 0), qs.length - 1);
    const grade = G.QuizCardGrade.state(m.aid);
    const questions = qs.map((/** @type {any} */ q) => {
      const es = G.QuizCardGroups.entries(m, q);
      const done = es.filter((/** @type {any} */ x) => x.r.result !== 'waiting' && x.r.result !== 'out');
      return {
        q: q,
        dropped: q.for_everyone === 'dropped',
        wait: q.for_everyone === 'dropped' ? 0 : es.filter((/** @type {any} */ x) => x.r.result === 'waiting').length,
        done: done.length,
        right: done.filter((/** @type {any} */ x) => x.r.result === 'right').length,
      };
    });
    const q = qs[at];
    const lay = G.QuizCardGroups.layout(m, q);
    /** @param {any} r */
    const key = r => q.id + '|' + r.id;
    return {
      aid: m.aid,
      m: m,
      q: q,
      at: at,
      questions: questions,
      layout: lay,
      total: lay.es.length,
      open: z.open,
      opened: grade.open,
      only: (/** @type {any} */ r) => {
        const x = r.who.find((/** @type {any} */ y) => y.v && y.v.note);
        return x ? !!x.v.note_only_me : !!z.only[key(r)];
      },
      note: (/** @type {any} */ r) => G.QuizCardOverride.common(r.who),
      onlyOne: (/** @type {any} */ x) => (x.v && x.v.note ? !!x.v.note_only_me : !!grade.only[x.attempt + '|' + q.id]),
    };
  }

  /** The By Question body of a card. @param {any} v */
  const panel = v => G.QuizCardQuestionDraw.panel(read(v));

  /** A row of this question's, by its id, among the rows and the ones folded into Other Answers and given once.
   * @param {any} z @param {string} id */
  function _find(z, id) {
    const l = z.layout;
    const all = l.rows.concat(l.once);
    l.rows.forEach((/** @type {any} */ r) => r.others && r.others.forEach((/** @type {any} */ o) => all.push(o)));
    return all.find((/** @type {any} */ r) => r.id === id) || null;
  }

  /** @param {HTMLElement} mount */
  function _tops(mount) {
    /** @type {Record<string, number>} */
    const out = {};
    mount
      .querySelectorAll('.qq-groups > li[data-k]')
      .forEach(el => (out[/** @type {HTMLElement} */ (el).dataset.k || ''] = el.getBoundingClientRect().top));
    return out;
  }

  /* Rows that fold or move glide to their place; Reduce Motion keeps them still. */
  /** @param {HTMLElement | null} mount @param {Record<string, number>} before */
  function _glide(mount, before) {
    if (!mount || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    mount.querySelectorAll('.qq-groups > li[data-k]').forEach(node => {
      const el = /** @type {HTMLElement} */ (node);
      const was = before[el.dataset.k || ''];
      const d = was === undefined ? 0 : was - el.getBoundingClientRect().top;
      if (Math.abs(d) > 1 && el.animate)
        el.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], {
          duration: 220,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
        });
    });
  }

  /** Run a write, then draw the card again with the focus where it was, the rows gliding to where they land.
   * @param {HTMLElement} mount @param {Promise<any> | any} work @param {string} [focus] */
  function _then(mount, work, focus) {
    const before = _tops(mount);
    return Promise.resolve(work).then(() => {
      G.QuizCardGrade.redraw(mount.dataset.aid || '', focus);
      _glide(
        /** @type {HTMLElement | null} */ (
          document.querySelector('.quiz-grade[data-aid="' + _id(mount.dataset.aid || '') + '"]')
        ),
        before,
      );
    });
  }

  /** A selector for the control that stands where this one does after a redraw. @param {HTMLElement} el */
  const _same = el => G.QuizCardGrade.same(el);

  /** Points as a number in range, '' as none; else null and a note on the box. @param {HTMLInputElement} el */
  function _typed(el) {
    const text = el.value.trim().replace(',', '.');
    const n = text === '' ? NaN : Number(text);
    if (text !== '' && !(n >= 0 && n <= Number(el.dataset.max))) {
      el.setCustomValidity('Points are 0 to ' + el.dataset.max + ' on this question.');
      el.reportValidity();
      return undefined;
    }
    el.setCustomValidity('');
    return text === '' ? null : Math.round(n * 2) / 2;
  }

  /** Ask first, then do. `at` keeps the box clear of the click. @param {string} title @param {string} message @param {string} ok @param {() => void} go @param {MouseEvent} e */
  function _ask(title, message, ok, go, e) {
    showConfirm(title, message, ok, 'primary', go);
    G.QuizResults.parts.keepClear(e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : null);
  }

  /** The words a Drop asks with: what the quiz becomes out of, and a competency left with fewer than three questions.
   * @param {any} z */
  function _dropText(z) {
    const { m, q } = z;
    const live = z.questions
      .filter((/** @type {any} */ x) => !x.dropped && x.q !== q)
      .map((/** @type {any} */ x) => x.q);
    const out = live.reduce((n, /** @type {any} */ x) => n + (Number(x.points) || 0), 0);
    const left = live.filter((/** @type {any} */ x) => x.tag_id === q.tag_id && Number(x.points) > 0).length;
    const tag = m.tags.find((/** @type {any} */ t) => t.id === q.tag_id);
    const few = !m.points && tag && Number(q.points) > 0 && left < 3 && left >= 2;
    return (
      'Drop Question ' +
      (z.at + 1) +
      '? It counts for no one and the quiz becomes out of ' +
      G.formatPoints(out) +
      '.' +
      (few
        ? ' ' +
          tag.name +
          ' would have ' +
          left +
          ' questions left, too few to suggest a level, so you pick its level yourself.'
        : '') +
      ' Every student keeps their answer, and you can bring it back.'
    );
  }

  /** @param {HTMLElement} mount @param {any} z @param {HTMLElement} el @param {MouseEvent} e */
  function _question(mount, z, el, e) {
    const q = z.q;
    const n = z.at + 1;
    const O = G.QuizCardOverride;
    const row = _find(z, el.dataset.row || '');
    const act = el.dataset.qq;
    if (act === 'full')
      return _ask(
        'Give Everyone Full Points',
        'Give everyone ' +
          G.formatPoints(q.points) +
          ' of ' +
          G.formatPoints(q.points) +
          ' on Question ' +
          n +
          ', whatever they answered? You can put it back.',
        'Give Full Points',
        () => _then(mount, O.everyone(z.m, q, 'full_points'), '[data-qq="restore"]'),
        e,
      );
    if (act === 'drop')
      return _ask(
        'Drop Question ' + n,
        _dropText(z),
        'Drop Question',
        () => _then(mount, O.everyone(z.m, q, 'dropped'), '[data-qq="restore"]'),
        e,
      );
    if (act === 'restore') return _then(mount, O.everyone(z.m, q, null), '[data-qq="full"]');
    if (act === 'accept' && row && row.accept)
      return _ask(
        'Count “' + row.accept.raw + '” As Right',
        'Count “' +
          row.accept.raw +
          '” as right on Question ' +
          n +
          '? It joins the key, so ' +
          G.QuizCardQuestionDraw.plural(row.who.length, 'student', 'students') +
          ' here get ' +
          G.formatPoints(q.points) +
          ' of ' +
          G.formatPoints(q.points) +
          ', and so does anyone who answers it later.',
        'Count As Right',
        () => _then(mount, O.accept(z.m, q, row.accept.form, true), '[data-qq="full"]'),
        e,
      );
    if (act === 'stop')
      return _then(mount, O.accept(z.m, q, JSON.parse(el.dataset.form || 'null'), false), '[data-qq="full"]');
    if (act === 'back' && row) return _then(mount, O.back(z.m, q, row.who), '[data-qq="full"]');
    if (act === 'toggle') {
      const key = q.id + '|' + el.dataset.row;
      z.open[key] = !z.open[key];
      return _then(mount, null, _same(el));
    }
    if (act === 'pts' && row) {
      const box = /** @type {HTMLInputElement} */ (
        el.parentElement && el.parentElement.querySelector('.quiz-grade-pts-box')
      );
      const by = Number(el.dataset.by);
      const now = box.value.trim() === '' ? null : Number(box.value.replace(',', '.'));
      const to = now === null ? (by > 0 ? 0.5 : 0) : now + by;
      return _then(
        mount,
        O.points(z.m, q, row.who, Math.min(Number(q.points), Math.max(0, to))),
        '[data-row="' + _id(row.id) + '"][data-qq="typed"]',
      );
    }
    return undefined;
  }

  /** One answer's override from By Student: Change Points, Back to the Key, Doesn't Count. @param {HTMLElement} mount @param {any} v @param {HTMLElement} el */
  function _own(mount, v, el) {
    const d = el.dataset;
    const st = G.QuizCardGrade.state(v.m.aid);
    const key = d.attempt + '|' + d.q;
    const a = v.answers.find((/** @type {any} */ x) => x.q.id === d.q);
    if (!a) return undefined;
    const x = { attempt: d.attempt, v: a.review };
    const O = G.QuizCardOverride;
    if (d.qq === 'edit') {
      st.edit[key] = !st.edit[key];
      return _then(mount, null, _same(el));
    }
    if (d.qq === 'out') return _then(mount, O.review(v.m, a.q, x, a.r.result === 'out' ? null : 'out'), _same(el));
    if (d.qq === 'cback')
      return _then(mount, O.review(v.m, a.q, x, null), '[data-qq="edit"][data-q="' + _id(d.q || '') + '"]');
    const box = /** @type {HTMLInputElement} */ (
      el.parentElement && el.parentElement.querySelector('.quiz-grade-pts-box')
    );
    const by = Number(d.by);
    const now = box.value.trim() === '' ? null : Number(box.value.replace(',', '.'));
    const to = now === null ? (by > 0 ? 0.5 : 0) : now + by;
    return _then(
      mount,
      O.review(v.m, a.q, x, 'changed', Math.min(Number(a.q.points), Math.max(0, to))),
      '.quiz-grade-pts-box[data-q="' + _id(d.q || '') + '"]',
    );
  }

  /** @param {HTMLElement} mount @param {any} v @param {HTMLElement} el */
  function _go(mount, v, el) {
    const st = G.QuizCardGrade.state(v.m.aid);
    const z = _z(v.m.aid);
    const act = el.dataset.qq;
    if (act === 'view') {
      st.view = el.dataset.view;
      return _then(mount, null, '.quiz-grade-title');
    }
    if (act === 'student') {
      st.view = 'student';
      st.sid = el.dataset.sid;
      return _then(mount, null, '.quiz-grade-title');
    }
    if (act === 'question' || act === 'step') {
      z.n = act === 'question' ? Number(el.dataset.n) : z.n + Number(el.dataset.by);
      return _then(mount, null, act === 'question' ? '.quiz-grade-row[aria-current="true"]' : '.quiz-grade-title');
    }
    if (act === 'edit' || act === 'out' || act === 'cback' || act === 'cpts') return _own(mount, v, el);
    if (act === 'comment') {
      const key = el.dataset.row;
      const q = read(v);
      const r = _find(q, key || '');
      const x = r && r.who[0];
      if (!x) return undefined;
      const k = x.attempt + '|' + q.q.id;
      const open = !!st.open[k] || !!(x.v && x.v.note);
      st.open[k] = !open;
      const work = open ? G.QuizOverrides.note(v.m.cid, v.m.aid, x.attempt, q.q.id, null, false) : null;
      return _then(mount, work, open ? _same(el) : '.quiz-grade-note textarea[data-q="' + _id(q.q.id) + '"]');
    }
    if (act === 'who' || act === 'owho') {
      const q = read(v);
      const only = el.dataset.only === 'true';
      if (act === 'owho') {
        const x = q.layout.es.find((/** @type {any} */ y) => y.attempt === el.dataset.attempt);
        st.only[el.dataset.attempt + '|' + q.q.id] = only;
        const text = x && x.v && x.v.note;
        return _then(
          mount,
          text ? G.QuizOverrides.note(v.m.cid, v.m.aid, el.dataset.attempt, q.q.id, text, only) : null,
          _same(el),
        );
      }
      const r = _find(q, el.dataset.row || '');
      if (!r) return undefined;
      z.only[q.q.id + '|' + r.id] = only;
      const text = q.note(r);
      return _then(mount, text ? G.QuizCardOverride.note(v.m, q.q, r.who, text, text, only) : null, _same(el));
    }
    return undefined;
  }

  /** @param {Event} e */
  function _click(e) {
    const t = /** @type {HTMLElement} */ (e.target);
    const el = t.closest ? /** @type {HTMLElement | null} */ (t.closest('[data-qq]')) : null;
    const mount = el && /** @type {HTMLElement | null} */ (el.closest('.quiz-grade'));
    if (
      !el ||
      !mount ||
      el.dataset.qq === 'typed' ||
      el.dataset.qq === 'gnote' ||
      el.dataset.qq === 'note' ||
      el.dataset.qq === 'ctyped'
    )
      return;
    const v = G.QuizCardGrade.read(mount.dataset.cid || '', mount.dataset.aid || '');
    if (!v) return;
    const act = el.dataset.qq || '';
    if (ROW_ACTS.indexOf(act) >= 0) _question(mount, read(v), el, /** @type {MouseEvent} */ (e));
    else _go(mount, v, el);
  }

  /** A box left or entered, or a comment typed in and left. @param {Event} e */
  function _change(e) {
    const el = /** @type {HTMLElement} */ (e.target);
    const mount = el.closest ? /** @type {HTMLElement | null} */ (el.closest('.quiz-grade')) : null;
    const act = el.dataset && el.dataset.qq;
    if (!mount || !act) return;
    const v = G.QuizCardGrade.read(mount.dataset.cid || '', mount.dataset.aid || '');
    if (!v) return;
    const O = G.QuizCardOverride;
    if (act === 'typed' || act === 'ctyped') {
      const to = _typed(/** @type {HTMLInputElement} */ (el));
      if (to === undefined) return;
      if (act === 'ctyped') {
        const a = v.answers.find((/** @type {any} */ x) => x.q.id === el.dataset.q);
        if (a)
          _then(
            mount,
            O.review(v.m, a.q, { attempt: el.dataset.attempt, v: a.review }, to === null ? null : 'changed', to),
            '.quiz-grade-pts-box[data-q="' + _id(el.dataset.q || '') + '"]',
          );
        return;
      }
      const z = read(v);
      const row = _find(z, el.dataset.row || '');
      if (row) _then(mount, O.points(z.m, z.q, row.who, to), '[data-row="' + _id(row.id) + '"][data-qq="typed"]');
    } else if (act === 'gnote') {
      const z = read(v);
      const row = _find(z, el.dataset.row || '');
      if (row) O.note(z.m, z.q, row.who, z.note(row), /** @type {HTMLTextAreaElement} */ (el).value, z.only(row));
    } else if (act === 'note') {
      G.QuizOverrides.note(
        v.m.cid,
        v.m.aid,
        el.dataset.attempt,
        el.dataset.q,
        /** @type {HTMLTextAreaElement} */ (el).value,
        el.dataset.only === 'true' || !!G.QuizCardGrade.state(v.m.aid).only[el.dataset.attempt + '|' + el.dataset.q],
      );
    }
  }

  /** Arrow keys down the questions; Enter in a points box on to the next answer waiting. @param {KeyboardEvent} e */
  function _keydown(e) {
    const el = /** @type {HTMLElement} */ (e.target);
    const mount = el.closest ? /** @type {HTMLElement | null} */ (el.closest('.quiz-grade')) : null;
    if (!mount || e.defaultPrevented) return;
    if (el.dataset.qq === 'question' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const to = Number(el.dataset.n) + (e.key === 'ArrowDown' ? 1 : -1);
      if (!mount.querySelector('[data-qq="question"][data-n="' + to + '"]')) return;
      e.preventDefault();
      const z = _z(mount.dataset.aid || '');
      z.n = to;
      G.QuizCardGrade.redraw(mount.dataset.aid, '.quiz-grade-row[aria-current="true"]');
    } else if (e.key === 'Enter' && el.dataset.qq === 'typed') {
      e.preventDefault();
      _change(/** @type {any} */ ({ target: el }));
      setTimeout(() => {
        const next = /** @type {HTMLElement | null} */ (mount.querySelector('.quiz-grade-pts-box:placeholder-shown'));
        if (next) next.focus();
      }, 60);
    }
  }

  /** The students in the class list that gave an answer, lit while the pointer or focus is on it. @param {Event} e */
  function _light(e) {
    const t = /** @type {HTMLElement} */ (e.target);
    const on = e.type === 'mouseover' || e.type === 'focusin';
    const el = on && t.closest ? /** @type {HTMLElement | null} */ (t.closest('.quiz-grade [data-sids]')) : null;
    const ids = el ? el.dataset.sids || '' : '';
    if (ids === lit) return;
    lit = ids;
    const set = ids.split(' ');
    document
      .querySelectorAll('#gb-roster-list .student-row')
      .forEach(row =>
        row.classList.toggle('is-lit', set.indexOf(/** @type {HTMLElement} */ (row).dataset.sid || '') >= 0),
      );
  }

  /** The name card sits under the count it belongs to, or over it near the bottom of the screen. @param {Event} e */
  function _card(e) {
    const t = /** @type {HTMLElement} */ (e.target);
    const wrap = t.closest ? t.closest('.qq-gn-wrap') : null;
    const card = /** @type {HTMLElement | null} */ (wrap && wrap.querySelector('.qq-peek'));
    if (!wrap || !card) return;
    const r = wrap.getBoundingClientRect();
    const h = card.offsetHeight || 160;
    card.style.left = Math.max(8, Math.round(r.right - 320)) + 'px';
    card.style.top = Math.round(r.bottom + h < window.innerHeight - 8 ? r.bottom : Math.max(8, r.top - h)) + 'px';
  }

  document.addEventListener('click', _click);
  document.addEventListener('change', _change);
  document.addEventListener('keydown', _keydown);
  ['mouseover', 'mouseout', 'focusin', 'focusout'].forEach(type => document.addEventListener(type, _light));
  ['mouseover', 'focusin'].forEach(type => document.addEventListener(type, _card));

  return { read: read, panel: panel };
})();
