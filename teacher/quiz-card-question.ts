// @ts-check
/* A quiz graded in its own card, By Question, and the overrides on one answer (Quiz Answers Board, slice G4;
   Overrides, Math10 and French9 of the board; docs/decisions/2026-12-05-quiz-grading-math.md, point 6).

   By Question: the questions down the left, one question's answers folded into rows on the right
   (teacher/quiz-card-groups.js); a row's points, Count As Right and Stop Counting, Back to the Key, one comment for
   everyone who gave it, Give Everyone Full Points and Drop This Question (each asks first). By Student: Change
   Points, Back to the Key and Doesn't Count on one answer. What a click writes is teacher/quiz-card-override.js's;
   the card's state and its redraw are teacher/quiz-card-grade.js's; the drawing is teacher/quiz-card-question-draw.js.
   Nothing here works out a grade. Dark until the quizCard build switch is on. */
export const QuizCardQuestion = (function () {
  'use strict';

  const G = window as any;
  const Z: Record<string, { n: number; open: Record<string, boolean>; only: Record<string, boolean>; ps?: boolean }> =
    {}; // aid → what this page has open on that card's By Question
  const ROW_ACTS = ['full', 'drop', 'restore', 'accept', 'stop', 'back', 'toggle', 'pts'];

  const _z = (aid: string) => Z[aid] || (Z[aid] = { n: 0, open: {}, only: {} });
  const _id = (s: string) => CSS.escape(s);

  /** What By Question draws for one card: the questions with their counts, and the one open, folded into rows.
   * @param v the card's view (QuizCardGrade.read) */
  function read(v: any) {
    const m = v.m;
    const z = _z(m.aid);
    const qs = G.QuizCardKit.keyOrder(m);
    const grade = G.QuizCardGrade.state(m.aid);
    if (grade.qid) z.n = qs.findIndex((q: any) => q.id === grade.qid);
    grade.qid = '';
    const at = Math.min(Math.max(z.n, 0), qs.length - 1);
    const questions = qs.map((q: any) => {
      const es = G.QuizCardGroups.entries(m, q);
      const done = es.filter((x: any) => x.r.result !== 'waiting' && x.r.result !== 'out');
      return {
        q: q,
        dropped: q.for_everyone === 'dropped',
        full: q.for_everyone === 'full_points',
        wait: q.for_everyone === 'dropped' ? 0 : es.filter((x: any) => x.r.result === 'waiting').length,
        done: done.length,
        right: done.filter((x: any) => x.r.result === 'right').length,
        level: quizByLevel(q),
      };
    });
    const q = qs[at];
    const lay = G.QuizCardGroups.layout(m, q);
    const key = (r: any) => q.id + '|' + r.id;
    return {
      aid: m.aid,
      m: m,
      q: q,
      // The passage it sits under (slice T7), its text shown on Show Passage.
      passage: quizPassageOf(G.QuizData.get(m.cid, m.aid), q),
      psShown: !!z.ps,
      at: at,
      questions: questions,
      layout: lay,
      total: lay.es.length,
      open: z.open,
      opened: grade.open,
      only: (r: any) => {
        const x = r.who.find((y: any) => y.v && y.v.note);
        return x ? !!x.v.note_only_me : !!z.only[key(r)];
      },
      note: (r: any) => G.QuizCardOverride.common(r.who),
      onlyOne: (x: any) => (x.v && x.v.note ? !!x.v.note_only_me : !!grade.only[x.attempt + '|' + q.id]),
    };
  }

  /** The By Question body of a card.*/
  const panel = (v: any) => G.QuizCardQuestionDraw.panel(read(v));

  /** A row of this question's, by its id, among the rows and the ones folded into Other Answers and given once.
   **/
  function _find(z: any, id: string) {
    const l = z.layout;
    const all = l.rows.concat(l.once);
    l.rows.forEach((r: any) => r.others && r.others.forEach((o: any) => all.push(o)));
    return all.find((r: any) => r.id === id) || null;
  }

  function _tops(mount: HTMLElement) {
    const out: Record<string, number> = {};
    mount
      .querySelectorAll('.qq-groups > li[data-k]')
      .forEach(el => (out[(el as HTMLElement).dataset.k || ''] = el.getBoundingClientRect().top));
    return out;
  }

  /* Rows that fold or move glide to their place; Reduce Motion keeps them still. */
  function _glide(mount: HTMLElement | null, before: Record<string, number>) {
    if (!mount || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    mount.querySelectorAll('.qq-groups > li[data-k]').forEach(node => {
      const el = node as HTMLElement;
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
   * */
  function _then(mount: HTMLElement, work: Promise<any> | any, focus: string) {
    const before = _tops(mount);
    return Promise.resolve(work).then(() => {
      G.QuizCardGrade.redraw(mount.dataset.aid || '', focus);
      _glide(
        document.querySelector('.quiz-grade[data-aid="' + _id(mount.dataset.aid || '') + '"]') as HTMLElement | null,
        before,
      );
    });
  }

  /** A selector for the control that stands where this one does after a redraw.*/
  const _same = (el: HTMLElement) => G.QuizCardGrade.same(el);

  /**
   * Ask first, then do. `at` keeps the box clear of the click.
   **/
  function _ask(title: string, message: string, ok: string, go: () => void, e: MouseEvent) {
    showConfirm(title, message, ok, 'primary', go);
    G.QuizResults.parts.keepClear(e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : null);
  }

  /**
   * Give Everyone Full Points, Drop This Question and Count As Right, each asking first.
   **/
  function _dialog(mount: HTMLElement, z: any, row: any, act: string, e: MouseEvent) {
    const q = z.q;
    const n = z.at + 1;
    const O = G.QuizCardOverride;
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
        G.QuizCardQuestionOpen.dropText(z),
        'Drop Question',
        () => _then(mount, O.everyone(z.m, q, 'dropped'), '[data-qq="restore"]'),
        e,
      );
    if (act === 'accept' && row && row.accept)
      return _ask(
        'Count “' + row.accept.raw + '” As Right',
        'Count “' +
          row.accept.raw +
          '” as right on Question ' +
          n +
          '? It joins the key, so ' +
          G.QuizCardGradeDraw.kit.plural(row.who.length, 'student', 'students') +
          ' here get ' +
          G.formatPoints(q.points) +
          ' of ' +
          G.formatPoints(q.points) +
          ', and so does anyone who answers it later.',
        'Count As Right',
        () => _then(mount, O.accept(z.m, q, row.accept.form, true), '[data-qq="full"]'),
        e,
      );
    return undefined;
  }

  function _question(mount: HTMLElement, z: any, el: HTMLElement, e: MouseEvent) {
    const q = z.q;
    const O = G.QuizCardOverride;
    const row = _find(z, el.dataset.row || '');
    const act = el.dataset.qq;
    if (act === 'full' || act === 'drop' || act === 'accept') return _dialog(mount, z, row, act, e);
    if (act === 'restore') return _then(mount, O.everyone(z.m, q, null), '[data-qq="full"]');
    if (act === 'stop')
      return _then(mount, O.accept(z.m, q, JSON.parse(el.dataset.form || 'null'), false), '[data-qq="full"]');
    if (act === 'back' && row) return _then(mount, O.back(z.m, q, row.who), '[data-qq="full"]');
    if (act === 'toggle') {
      const key = q.id + '|' + el.dataset.row;
      z.open[key] = !z.open[key];
      return _then(mount, null, _same(el));
    }
    if (act === 'pts' && row)
      return _then(
        mount,
        O.points(z.m, q, row.who, G.QuizCardKit.steppedPoints(el)),
        '[data-row="' + _id(row.id) + '"][data-qq="typed"]',
      );
    return undefined;
  }

  /**
   * One answer's override from By Student: Change Points, Back to the Key, Doesn't Count.
   **/
  function _own(mount: HTMLElement, v: any, el: HTMLElement) {
    const d = el.dataset;
    const st = G.QuizCardGrade.state(v.m.aid);
    const key = d.attempt + '|' + d.q;
    const a = v.answers.find((x: any) => x.q.id === d.q);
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
    return _then(
      mount,
      O.review(v.m, a.q, x, 'changed', G.QuizCardKit.steppedPoints(el)),
      '.quiz-grade-pts-box[data-q="' + _id(d.q || '') + '"]',
    );
  }

  /**
   * Add a Comment and its For the Student / Only Me switch, on one student's answer or on a row's.
   **/
  function _comments(mount: HTMLElement, v: any, el: HTMLElement) {
    const st = G.QuizCardGrade.state(v.m.aid);
    const z = _z(v.m.aid);
    const act = el.dataset.qq;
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
        const x = q.layout.es.find((y: any) => y.attempt === el.dataset.attempt);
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

  function _go(mount: HTMLElement, v: any, el: HTMLElement) {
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
    if (act === 'comment' || act === 'who' || act === 'owho') return _comments(mount, v, el);
    if (act === 'passage') {
      z.ps = !z.ps;
      return _then(mount, null, '[data-qq="passage"]');
    }
    return undefined;
  }

  function _click(e: Event) {
    const t = e.target as HTMLElement;
    const el = t.closest ? (t.closest('[data-qq]') as HTMLElement | null) : null;
    const mount = el && (el.closest('.quiz-grade') as HTMLElement | null);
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
    if (ROW_ACTS.indexOf(act) >= 0) _question(mount, read(v), el, e as MouseEvent);
    else _go(mount, v, el);
  }

  /** A box left or entered, or a comment typed in and left.*/
  function _change(e: Event) {
    const el = e.target as HTMLElement;
    const mount = el.closest ? (el.closest('.quiz-grade') as HTMLElement | null) : null;
    const act = el.dataset && el.dataset.qq;
    if (!mount || !act) return;
    const v = G.QuizCardGrade.read(mount.dataset.cid || '', mount.dataset.aid || '');
    if (!v) return;
    const O = G.QuizCardOverride;
    if (act === 'typed' || act === 'ctyped') {
      const to = G.QuizCardKit.typedPoints(el as HTMLInputElement);
      // Not a number: the saved points come back.
      if (to === undefined) return _then(mount, null, _same(el));
      if (act === 'ctyped') {
        const a = v.answers.find((x: any) => x.q.id === el.dataset.q);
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
      if (row) O.note(z.m, z.q, row.who, z.note(row), (el as HTMLTextAreaElement).value, z.only(row));
    } else if (act === 'note') {
      G.QuizOverrides.note(
        v.m.cid,
        v.m.aid,
        el.dataset.attempt,
        el.dataset.q,
        (el as HTMLTextAreaElement).value,
        el.dataset.only === 'true' || !!G.QuizCardGrade.state(v.m.aid).only[el.dataset.attempt + '|' + el.dataset.q],
      );
    }
  }

  /** Arrow keys down the questions; Enter in a points box on to the next answer waiting.*/
  function _keydown(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    const mount = el.closest ? (el.closest('.quiz-grade') as HTMLElement | null) : null;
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
      _change({ target: el } as any);
      setTimeout(() => {
        const next = mount.querySelector('.quiz-grade-pts-box:placeholder-shown') as HTMLElement | null;
        if (next) next.focus();
      }, 60);
    }
  }

  document.addEventListener('click', _click);
  document.addEventListener('change', _change);
  document.addEventListener('keydown', _keydown);

  return { read: read, panel: panel, find: _find };
})();

window.QuizCardQuestion = QuizCardQuestion; // bridge until the classic files that read it import it
