// @ts-check
/* Reflect on Feedback, on the student's page (S10-F1; the artboard's
   "Reflect on Feedback", "Reflect, Not Sure", "Reflection Sent", "Your
   Teacher Answered" and "Reflect on Feedback on a Chromebook").

   Opened from Your Feedback (or View Work) on a returned piece, while
   the class has Reflect on Feedback on (off until the teacher turns it
   on): Does the Feedback Make Sense? Yes leads to What Will You Do Next
   Time? and What Went Well?; Not Sure to a question for the teacher. Once
   sent, the same button shows what was sent and, when it comes, the
   teacher's answer, with Does It Make Sense Now? (Yes, or Still Not Sure
   and one more question).

   Demo Mode only (#demo-card-reflect): every answer comes from
   s/feedback.js (StudentPage.feedbackAsk), which answers as Batch C's
   `reflect` and `reply` are written to. Nothing is sent anywhere; outside
   Demo Mode nothing is asked. The plan goes on the next piece to do
   (shared/student-view.js, S10-F2) and Check and Send asks Did You Do It?
   (s/send.js).

   Every answer draws only if this reflection is still on screen for the
   same student (StudentPage.whileCurrent drops it after Done, a new card
   or another class). A reply of the wrong kind says it couldn't reach
   FullVision; nothing is left stuck. */
import { esc } from '../shared/html.ts';

/** The four boxes a reflection holds words in. */
type RflField = 'plan' | 'went' | 'question' | 'follow';

(function () {
  'use strict';

  if (typeof StudentPage === 'undefined' || !StudentPage.addScreens) return;

  let S = null as unknown as StudentPageState; // the page's state (student.js); set by share() before any use
  const LIMIT = 1000;
  const NETWORK = 'FullVision could not be reached. Check the internet connection and try again.';

  // The board's sentence starters: what each puts in the box.
  const STARTERS: Record<string, string[][]> = {
    plan: [
      ['Next time I’ll…', 'Next time I’ll '],
      ['I’ll practise…', 'I’ll practise '],
      ['Before I start, I’ll…', 'Before I start, I’ll '],
    ],
    went: [
      ['I’m proud of…', 'I’m proud of '],
      ['I got better at…', 'I got better at '],
    ],
    question: [
      ['What does … mean?', 'What does '],
      ['Can you show me an example of…', 'Can you show me an example of '],
      ['I don’t know how to…', 'I don’t know how to '],
    ],
  };
  const FIELDS: Record<string, string> = {
    plan: 'sp-reflect-plan',
    went: 'sp-reflect-went',
    question: 'sp-reflect-question',
    follow: 'sp-reflect-follow',
  };

  function view(): SvView | null {
    return S && typeof (StudentPage as StudentPageFull).viewOf === 'function'
      ? (StudentPage as StudentPageFull).viewOf(S)
      : null;
  }
  function pieceOf(id: string): SvPiece | null {
    const v = view();
    return (
      (v &&
        v.work.filter(function (p) {
          return p.id === id;
        })[0]) ||
      null
    );
  }
  function day(iso: string | undefined): string {
    const t = iso ? new Date(iso) : null;
    return t && !isNaN(t.getTime()) ? t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : '';
  }
  // Only a returned piece with a result, in a class with Reflect on Feedback on.
  function canReflect(v: SvView | null, p: SvPiece | null): boolean {
    return !!(v && v.reflectOn && p && p.kind === 'back' && p.result && p.result.text);
  }

  // Is this reflection still the one on screen, for the student on screen?
  function current(r: RflState): boolean {
    return !!S && S.reflect === r && S.screen === 'reflect' && !!S.page && S.page.student.id === r.student;
  }

  /* ── Opening and leaving ───────────────────────────────────── */

  function stepFor(p: SvPiece): string {
    const r = p.reflection;
    if (!r) return 'form';
    return r.answer || r.followUpAnswer ? 'answer' : 'sent';
  }

  function open(id: string) {
    const v = view();
    const p = pieceOf(id) as SvPiece;
    if (!canReflect(v, p)) return;
    S.reflect = {
      id: p.id,
      student: S.page!.student.id,
      step: stepFor(p),
      sense: '',
      plan: '',
      went: '',
      question: '',
      follow: '',
      asking: false, // Still Not Sure chosen: the box for one more question shows
      busy: false,
      message: '',
    };
    S.screen = 'reflect';
    StudentPage.paint('#sp-reflect-title');
    seen(S.reflect);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  }

  // A teacher's answer on screen is marked seen (`answer-seen`, a real card only; s/feedback.js).
  function seen(r: RflState) {
    if (r.step === 'answer' && typeof (StudentPage as StudentPageFull).feedbackSeen === 'function')
      (StudentPage as StudentPageFull).feedbackSeen([r.id]);
  }

  function leave() {
    const id = S.reflect ? S.reflect.id : '';
    S.reflect = null;
    S.screen = 'assignments';
    StudentPage.paint(id ? '[data-act="reflect-open"]' : '#sp-fb-title');
  }

  /* ── Sending ───────────────────────────────────────────────── */

  function said(res: { error?: string } | null | undefined): string {
    const e = res && res.error;
    if (e === 'reflect_off') return 'Reflect on Feedback is turned off for this class.';
    if (e === 'not_returned' || e === 'not_found') return 'This assignment does not accept a reflection now.';
    if (e === 'already_asked') return 'You have already submitted a question. Your teacher will answer it here.';
    return NETWORK;
  }

  function ready(r: RflState): boolean {
    if (r.step === 'form') {
      if (r.sense === 'yes') return !!r.plan.trim();
      if (r.sense === 'not_sure') return !!r.question.trim();
      return false;
    }
    return r.asking && !!r.follow.trim();
  }

  function sendReflection() {
    const r = S.reflect;
    if (!r || r.busy || r.step !== 'form' || !ready(r)) return Promise.resolve();
    const body = {
      enrollment_id: r.student,
      assessment_id: r.id,
      reflection:
        r.sense === 'yes'
          ? { makes_sense: 'yes', plan: r.plan.trim(), went_well: r.went.trim() || null }
          : { makes_sense: 'not_sure', question: r.question.trim() },
    } as unknown as FbBody;
    return go(r, 'reflect', body, function () {
      r!.step = 'sent';
      return '#sp-reflect-title';
    });
  }

  function sendReply(sense: string): Promise<void> {
    const r = S.reflect;
    if (!r || r.busy || r.step !== 'answer') return Promise.resolve();
    if (sense === 'not_sure' && !r.follow.trim()) return Promise.resolve();
    const body = {
      enrollment_id: r.student,
      assessment_id: r.id,
      reply: sense === 'yes' ? { sense_now: 'yes' } : { sense_now: 'not_sure', follow_up: r.follow.trim() },
    } as FbBody;
    return go(r, 'reply', body, function () {
      r!.asking = false;
      r!.follow = '';
      return sense === 'yes' ? '[data-act="reflect-sense-now"][data-value="yes"]' : '#sp-reflect-title';
    });
  }

  function go(r: RflState, route: string, body: FbBody, done: () => string): Promise<void> {
    r.busy = true;
    r.message = '';
    StudentPage.paint();
    const ask =
      typeof (StudentPage as StudentPageFull).feedbackAsk === 'function'
        ? (StudentPage as StudentPageFull).feedbackAsk
        : null;
    const answer = ask ? ask(route, body) : Promise.resolve({ ok: false, error: 'network' });
    return StudentPage.whileCurrent(
      Promise.resolve(answer).then(null, function () {
        return { ok: false, error: 'network' };
      }),
    ).then(function (res: StudentRouteReply) {
      // The student left, or another student signed in, while it was on its way.
      if (!current(r)) return;
      r.busy = false;
      if (res && res.ok === true && res.reflection && typeof res.reflection === 'object') {
        StudentPage.paint(done());
        return;
      }
      if (res && res.error === 'already_answered') {
        // The teacher answered meanwhile: show the answer.
        r.step = 'answer';
        StudentPage.paint('#sp-reflect-title');
        seen(r);
        return;
      }
      r.message = said(res);
      StudentPage.paint('#sp-reflect-msg');
    });
  }

  /* ── Drawing ───────────────────────────────────────────────── */

  const BACK =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7"/></svg>';
  const TICK =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  // A chosen answer's colour, as the boards: Yes green, Not Sure amber, the rest blue.
  const TONE: Record<string, string> = { yes: ' sp-choice-green', not_sure: ' sp-choice-amber' };

  function backHtml() {
    return (
      '<button type="button" class="sp-fb-back sp-reflect-back" data-act="reflect-back">' +
      BACK +
      '<span>Feedback</span></button>'
    );
  }

  function head(title: string, sub: string): string {
    return (
      backHtml() +
      '<div class="sp-fb-head"><h1 class="sp-fb-title" id="sp-reflect-title" tabindex="-1">' +
      esc(title) +
      '</h1>' +
      (sub ? '<p class="sp-fb-sub">' + esc(sub) + '</p>' : '') +
      '</div>'
    );
  }

  function choicesHtml(label: string, act: string, options: string[][], chosen: string, busy: boolean): string {
    return (
      '<div class="sp-choices" role="radiogroup" aria-label="' +
      esc(label) +
      '">' +
      options
        .map(function (o, i) {
          const on = chosen === o[0];
          return (
            '<button type="button" class="sp-choice' +
            (TONE[o[0]] || '') +
            '" role="radio" aria-checked="' +
            on +
            '" tabindex="' +
            (on || (!chosen && i === 0) ? '0' : '-1') +
            '" data-act="' +
            act +
            '" data-value="' +
            o[0] +
            '"' +
            (busy ? ' disabled' : '') +
            '>' +
            esc(o[1]) +
            '</button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function startersHtml(field: string): string {
    return (
      '<div class="sp-starters">' +
      STARTERS[field]
        .map(function (s, i) {
          return (
            '<button type="button" class="sp-starter" data-act="reflect-starter" data-field="' +
            field +
            '" data-n="' +
            i +
            '">' +
            esc(s[0]) +
            '</button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  // Named by its label for a screen reader; the starters above it say what to write, not grey words inside it.
  function boxHtml(field: string, value: string, label: string): string {
    return (
      '<textarea class="sp-reflect-box" id="' +
      FIELDS[field] +
      '" maxlength="' +
      LIMIT +
      '" rows="3" aria-label="' +
      esc(label) +
      '"' +
      '>' +
      esc(value) +
      '</textarea>'
    );
  }

  // A step's number; a green check once it is answered (step 1 on Yes, the board).
  function stepHtml(n: number, title: string, body: string, aside?: string, done?: boolean): string {
    return (
      '<section class="sp-reflect-step"><h2 class="sp-reflect-step-title">' +
      (done
        ? '<span class="sp-reflect-n sp-reflect-n-done" aria-hidden="true">' + TICK + '</span>'
        : '<span class="sp-reflect-n" aria-hidden="true">' + n + '</span>') +
      esc(title) +
      (aside ? '<span class="sp-reflect-aside">' + esc(aside) + '</span>' : '') +
      '</h2>' +
      body +
      '</section>'
    );
  }

  function saidHtml(p: SvPiece): string {
    if (!p.comment) return '';
    return (
      '<section class="sp-fb-card sp-reflect-said"><h2 class="sp-fb-label">' +
      'Your Teacher Said' +
      '</h2><p class="sp-fb-comment-words">' +
      esc(p.comment) +
      '</p></section>'
    );
  }

  function messageHtml(r: RflState): string {
    return r.message
      ? '<p class="sp-msg" id="sp-reflect-msg" role="alert" tabindex="-1">' + esc(r.message) + '</p>'
      : '';
  }

  // Reflect on Feedback and Reflect, Not Sure (the boards). On a Chromebook
  // the teacher's words sit left of the steps and Send is pinned bottom right.
  function formHtml(r: RflState, p: SvPiece, v: SvView): string {
    const who = 'your teacher';
    const said = saidHtml(p);
    let first = choicesHtml(
      'Does the feedback make sense?',
      'reflect-sense',
      [
        ['yes', 'Yes'],
        ['not_sure', 'Not Sure'],
      ],
      r.sense,
      r.busy,
    );
    if (r.sense === 'not_sure') {
      // Not Sure: the reassurance, the starters and the question in step 1's card.
      first +=
        '<p class="sp-reflect-line">' +
        esc('Ask ' + who + ' about the part that is unclear.') +
        '</p>' +
        startersHtml('question') +
        boxHtml('question', r.question, 'Question for ' + who);
    }
    let steps = stepHtml(1, 'Does the Feedback Make Sense?', first, '', r.sense === 'yes');
    if (r.sense === 'yes') {
      steps +=
        stepHtml(
          2,
          'What Will You Do Next Time?',
          startersHtml('plan') + boxHtml('plan', r.plan, 'What will you do next time?'),
        ) +
        stepHtml(3, 'What Went Well?', startersHtml('went') + boxHtml('went', r.went, 'What went well?'), 'Optional');
    }
    let body =
      head('Reflect on Feedback', p.title) +
      '<div class="sp-reflect-cols' +
      (said ? '' : ' sp-reflect-cols-one') +
      '">' +
      (said ? '<div class="sp-reflect-left">' + said + '</div>' : '') +
      '<div class="sp-reflect-right">' +
      steps +
      '</div></div>';
    if (r.sense) {
      body +=
        '<div class="sp-reflect-foot">' +
        '<p class="sp-reflect-private">' +
        esc('Only ' + who + ' sees this.') +
        '</p>' +
        messageHtml(r) +
        '<button type="button" class="sp-btn sp-btn-primary sp-btn-big sp-reflect-send" data-act="reflect-send"' +
        (!ready(r) || r.busy ? ' disabled' : '') +
        '>' +
        esc(r.busy ? 'Sending…' : r.sense === 'yes' ? 'Submit Reflection' : 'Submit Question') +
        '</button></div>';
    }
    return body;
  }

  // Reflection Sent (the board), and its question form (mine): centred, the
  // check above the title, the plan in amber, Done at the bottom.
  function sentHtml(r: RflState, p: SvPiece, v: SvView): string {
    const mine = (p.reflection || {}) as SvReflection;
    const who = 'Your teacher';
    const plan = mine.makesSense === 'yes';
    return (
      backHtml() +
      '<section class="sp-reflect-sent"><span class="sp-reflect-sent-tick" aria-hidden="true">' +
      TICK +
      '</span><h1 class="sp-fb-title" id="sp-reflect-title" tabindex="-1">' +
      esc(plan ? 'Reflection Submitted' : 'Question Submitted') +
      '</h1><p class="sp-reflect-line">' +
      esc(plan ? who + ' will read it.' : who + ' will answer it here.') +
      '</p>' +
      (plan
        ? '<div class="sp-reflect-plan"><h2 class="sp-fb-label">Your Plan</h2><p class="sp-plan-words">' +
          esc(mine.plan) +
          '</p>' +
          '<p class="sp-reflect-plan-when">' +
          esc('This plan will appear on your next ' + ((v.course && v.course.name) || 'class') + ' assignment.') +
          '</p></div>'
        : '<div class="sp-fb-card sp-reflect-asked"><h2 class="sp-fb-label">You Asked</h2><p class="sp-plan-words">' +
          esc(mine.question) +
          '</p></div>') +
      '</section>' +
      '<div class="sp-reflect-foot sp-reflect-foot-done"><button type="button" class="sp-btn sp-btn-primary sp-btn-big" data-act="reflect-back">Done</button></div>'
    );
  }

  function bubbleHtml(who: string, when: string, words: string, theirs: boolean): string {
    return (
      '<div class="sp-bubble' +
      (theirs ? ' sp-bubble-theirs' : ' sp-bubble-mine') +
      '"><p class="sp-bubble-who">' +
      '<span>' +
      esc(who + (when ? ', ' + when : '')) +
      '</span></p><p class="sp-bubble-words">' +
      esc(words) +
      '</p></div>'
    );
  }

  // View Teacher Response (the board): the question and the answer, then Does It Make Sense Now?
  function answerHtml(r: RflState, p: SvPiece): string {
    const mine = (p.reflection || {}) as SvReflection;
    const who = 'Your Teacher';
    const asked = mine.makesSense === 'not_sure';
    const talk =
      (asked
        ? bubbleHtml('You Asked', day(mine.sentAt), mine.question, false)
        : bubbleHtml('Your Plan', day(mine.sentAt), mine.plan, false)) +
      (mine.answer ? bubbleHtml(who, day(mine.answeredAt), mine.answer, true) : '') +
      (mine.followUp ? bubbleHtml('You Asked', '', mine.followUp, false) : '') +
      (mine.followUpAnswer ? bubbleHtml(who, day(mine.followUpAnsweredAt), mine.followUpAnswer, true) : '');
    let after = '';
    if (asked && mine.answer) {
      const sense = mine.senseNow || (r.asking ? 'not_sure' : '');
      after +=
        '<section class="sp-reflect-step sp-reflect-now"><h2 class="sp-reflect-step-title">Does It Make Sense Now?</h2>' +
        choicesHtml(
          'Does it make sense now?',
          'reflect-sense-now',
          [
            ['yes', 'Yes'],
            ['not_sure', 'Still Not Sure'],
          ],
          sense,
          r.busy || !!mine.senseNow,
        ) +
        // Not the board's "Then make your plan for next time.": Make My Plan isn't built (PR 1074).
        (mine.senseNow === 'yes'
          ? '<p class="sp-reflect-line">Your teacher will see that it makes sense now.</p>'
          : '') +
        '</section>';
      if (!mine.senseNow && r.asking) {
        after +=
          '<section class="sp-reflect-step">' +
          boxHtml('follow', r.follow, 'Question for your teacher') +
          '</section>' +
          messageHtml(r) +
          '<button type="button" class="sp-btn sp-btn-primary sp-btn-big" data-act="reflect-follow"' +
          (!ready(r) || r.busy ? ' disabled' : '') +
          '>' +
          esc(r.busy ? 'Sending…' : 'Ask ' + who) +
          '</button>';
      } else if (mine.followUp && !mine.followUpAnswer) {
        after += '<p class="sp-reflect-line">' + 'Your teacher will answer it here.' + '</p>';
      }
      if (!r.asking) after += messageHtml(r);
    }
    return head('Teacher Response', p.title) + '<div class="sp-talk">' + talk + '</div>' + after;
  }

  function renderReflect(state: StudentPageState): string {
    const r = state.reflect;
    const v = view() as SvView;
    const p = r && state.page && state.page.student.id === r.student ? pieceOf(r.id) : null;
    if (!p || !canReflect(v, p)) {
      return '<main class="sp-main sp-main-center"><p class="sp-lead" role="status">Loading Page…</p></main>';
    }
    // What the page holds now decides the step, once something was sent (or answered meanwhile).
    if (r!.step === 'form' && p.reflection) r!.step = stepFor(p);
    const body =
      r!.step === 'answer' ? answerHtml(r!, p) : r!.step === 'sent' ? sentHtml(r!, p, v) : formHtml(r!, p, v);
    return (
      '<main class="sp-main sp-reflect"><div class="sp-view sp-reflect-view"><section class="sp-feedback">' +
      body +
      '</section></div>' +
      (state.demo ? '<p class="sp-fine">This is Demo Mode. Nothing is sent anywhere.</p>' : '') +
      '</main>'
    );
  }

  /* ── Presses ───────────────────────────────────────────────── */

  function onClick(act: string, el: Element | null) {
    if (!S) return;
    const attr = function (n: string) {
      return (el && el.getAttribute && el.getAttribute(n)) || '';
    };
    if (act === 'card-done' || act === 'class-open' || act === 'card-add') {
      S.reflect = null;
      return;
    }
    if (act === 'reflect-open') return open(attr('data-piece'));
    const r = S.reflect;
    if (S.screen !== 'reflect' || !r) return;
    if (act === 'reflect-back') return leave();
    if (r.busy) return;
    if (act === 'reflect-sense' && r.step === 'form') {
      const v = attr('data-value');
      if (v !== 'yes' && v !== 'not_sure') return;
      r.sense = v;
      r.message = '';
      return StudentPage.paint('[data-act="reflect-sense"][data-value="' + v + '"]');
    }
    if (act === 'reflect-starter') {
      const field = attr('data-field') as RflField;
      const s = STARTERS[field] && STARTERS[field][Number(attr('data-n'))];
      if (!s || !FIELDS[field]) return;
      const had = r[field] || '';
      r[field] = (had && !/\s$/.test(had) ? had + ' ' : had) + s[1];
      r[field] = r[field].slice(0, LIMIT);
      StudentPage.paint('#' + FIELDS[field]);
      const box = (
        typeof document !== 'undefined' ? document.getElementById(FIELDS[field]) : null
      ) as HTMLTextAreaElement | null;
      if (box && typeof box.setSelectionRange === 'function') box.setSelectionRange(r[field].length, r[field].length);
      return;
    }
    if (act === 'reflect-send') return sendReflection();
    if (act === 'reflect-sense-now' && r.step === 'answer') {
      if (attr('data-value') === 'yes') return sendReply('yes');
      if (attr('data-value') === 'not_sure') {
        r.asking = true;
        return StudentPage.paint('#' + FIELDS.follow);
      }
    }
    if (act === 'reflect-follow') return sendReply('not_sure');
  }

  // Typing keeps the focus: the words are kept and Send follows them, with no redraw.
  function onInput(el: HTMLTextAreaElement | null) {
    if (!el || !S || !S.reflect || S.screen !== 'reflect') return;
    const r = S.reflect;
    let field = null as RflField | null;
    Object.keys(FIELDS).forEach(function (k) {
      if (FIELDS[k] === el.id) field = k as RflField;
    });
    if (!field) return;
    r[field] = String(el.value || '').slice(0, LIMIT);
    const button =
      typeof document !== 'undefined' ? document.querySelector('.sp-reflect-send, [data-act="reflect-follow"]') : null;
    if (button) {
      if (ready(r) && !r.busy) button.removeAttribute('disabled');
      else button.setAttribute('disabled', '');
    }
  }

  StudentPage.addScreens({
    file: 'reflect',
    render: { reflect: renderReflect },
    click: onClick,
    input: onInput,
    share: function (state: StudentPageState) {
      S = state;
    },
    test: {
      sendReflection: sendReflection,
      sendReply: sendReply,
    },
  });
})();
