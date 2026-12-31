// @ts-check
/* The questionnaire on the student page (docs/STUDENT-VOICE-PLAN.md, PR 7;
   canvas screens 2–5): Is This You, one page per part (the questionnaire,
   then its Goal Check-In), and Sent. Moved out of student.js, which holds
   the code box, the identity check, the edge function and drafts, and loads
   first. This file adds its screens with StudentPage.addScreens. */
import { esc } from '../shared/html.ts';

(function () {
  'use strict';

  // A copy of student.js from before the split holds these screens itself.
  if (typeof StudentPage === 'undefined' || !StudentPage.addScreens) return;

  const MESSAGES = StudentPage.MESSAGES;
  const className = StudentPage.className;
  const fmtDate = StudentPage.fmtDate;
  const header = StudentPage.header;
  const codeBox = StudentPage.codeBox;
  const slipParts = StudentPage.slipParts;
  const identityFields = StudentPage.identityFields;
  const verifyIdentity = StudentPage.verifyIdentity;
  const saveDraft = StudentPage.saveDraft;
  const clearDraft = StudentPage.clearDraft;
  const paint = StudentPage.paint;
  const grow = StudentPage.grow;
  // A teacher-built reflection's questions and the new kinds (s/question-kinds.js); a copy of
  // index.html from before it draws the ready-made reflections as it always did.
  const Kinds: typeof StudentQuestionKinds | null =
    typeof StudentQuestionKinds !== 'undefined' ? StudentQuestionKinds : null;
  const STARRED = 'Answer the questions marked with a star first.';
  const PREVIEW_KEY = 'fv-reflect-preview';

  // The page's state and its #app: student.js's own, handed over by share.
  // Both are set by share() in s/student.js at page start, before any use.
  let S = null as unknown as StudentPageState;
  let root = null as unknown as HTMLElement;

  const CORE: Record<string, { name: string; group: string; line: string }> = {
    COM: { name: 'Communicating', group: 'Communication', line: 'I can share my ideas and listen to others.' },
    COL: { name: 'Collaborating', group: 'Communication', line: 'I can work with others toward a shared goal.' },
    CT: { name: 'Creative Thinking', group: 'Thinking', line: 'I can come up with new ideas and try them out.' },
    CRT: {
      name: 'Critical & Reflective Thinking',
      group: 'Thinking',
      line: 'I can ask questions, weigh evidence and think about my learning.',
    },
    PPI: {
      name: 'Personal & Cultural Identity',
      group: 'Personal & Social',
      line: 'I know what makes me who I am and what I value.',
    },
    PAR: {
      name: 'Personal Awareness & Responsibility',
      group: 'Personal & Social',
      line: 'I can set goals, manage my feelings and take care of myself.',
    },
    SAR: {
      name: 'Social Awareness & Responsibility',
      group: 'Personal & Social',
      line: 'I can be kind, include others and care for my community.',
    },
  };
  const CORE_ORDER = ['COM', 'COL', 'CT', 'CRT', 'PPI', 'PAR', 'SAR'];
  const GROUPS = ['Communication', 'Thinking', 'Personal & Social'];
  const STEPS = ['Beginning', 'Growing', 'Confident', 'Leading'];

  /* ── Small helpers ─────────────────────────────────────────── */

  function allQuestions(data: SqData | null | undefined): SqQuestion[] {
    const out: SqQuestion[] = [];
    const skip = noGoalQuestions(data);
    ((data && data.parts) || []).forEach(function (p) {
      (p.questions || []).forEach(function (q) {
        if (!skip[q.id]) out.push(q);
      });
    });
    return out;
  }

  /* A Goal Check-In's part is grouped as the phone shows it: a goal status
     question and the ones after it, then a Core Competency pick and the
     ones after it. */
  function goalGroups(part: SqPart): SqGoalGroup[] {
    const groups: SqGoalGroup[] = [];
    let cur = null as SqGoalGroup | null;
    (part.questions || []).forEach(function (q) {
      if (q.kind === 'goal_status' || q.kind === 'core_pick' || !cur) {
        cur = { lead: q.kind, items: [] };
        groups.push(cur);
      }
      cur.items.push(q);
    });
    return groups;
  }

  function hasCourseGoal(data: SqData | null | undefined) {
    const goal = data && data.context && data.context.course_goal;
    return !!(goal && String(goal.text || '').trim());
  }

  /* With no course goal written yet there is nothing to check on: the goal
     status and its next step are left out ({question id: true}). */
  function noGoalQuestions(data: SqData | null | undefined): Record<string, boolean> {
    const out: Record<string, boolean> = {};
    if (!data || !data.parts || hasCourseGoal(data)) return out;
    data.parts.forEach(function (p) {
      if (p.kind !== 'goal_checkin') return;
      goalGroups(p).forEach(function (g) {
        if (g.lead !== 'goal_status') return;
        g.items.forEach(function (q) {
          out[q.id] = true;
        });
      });
    });
    return out;
  }

  /* "this class" in a ready-made prompt reads as the class's name. A
     teacher's own words (a `custom` part, and the preview, which is one)
     stay as they wrote them. */
  function promptText(q: SqQuestion, course: string | undefined, part?: SqPart): string {
    const p = q.prompt || '';
    if (part && part.kind === 'custom') return p;
    return course ? p.replace(/\bthis class\b/g, course) : p;
  }

  function isNewKind(q: SqQuestion) {
    return !!Kinds && Kinds.isNew(q.kind);
  }

  function isAnswered(q: SqQuestion, v: SqAnswer): boolean {
    if (Kinds && isNewKind(q)) return Kinds.isAnswered(q, v);
    if (v == null) return false;
    if (typeof v === 'string') return v.trim() !== '';
    if (Array.isArray(v))
      return v.some(function (x) {
        return String(x || '').trim() !== '';
      });
    if (q.kind === 'scale4') {
      if ((v as SqScaleAnswer).level) return true;
      if ((v as SqScaleAnswer).levels && Object.keys((v as SqScaleAnswer).levels as Record<string, number>).length)
        return true;
      const w = (v as SqScaleAnswer).why;
      if (typeof w === 'string') return w.trim() !== '';
      return !!(
        w &&
        Object.keys(w).some(function (k) {
          return String((w as Record<string, string>)[k] || '').trim() !== '';
        })
      );
    }
    return false;
  }

  // Answered in full: a likert needs every statement (s/question-kinds.js); the rest as isAnswered.
  function isComplete(q: SqQuestion, v: SqAnswer): boolean {
    return Kinds && isNewKind(q) ? Kinds.isComplete(q, v) : isAnswered(q, v);
  }

  /* The progress counts the questions every student answers; the private
     note to the teacher is extra, and a section heading takes no answer. */
  function countedQuestions(data: SqData | null | undefined) {
    return allQuestions(data).filter(function (q) {
      return !q.teacher_only && q.kind !== 'section';
    });
  }

  /* A teacher-built reflection's choice answers as the questions are now
     (s/question-kinds.js choiceKept): a draft kept before a choice was
     renamed or removed loses the old text, so what is shown, counted and
     sent agree. The ready-made reflections' choices are left as they are. */
  function tidyChoices(state: StudentPageState) {
    if (!Kinds || !state || !state.answers) return;
    const kinds = Kinds;
    (((state.data && state.data.parts) || []) as SqPart[]).forEach(function (p) {
      if (p.kind !== 'custom') return;
      (p.questions || []).forEach(function (q) {
        if (q.kind !== 'choice' || !Object.prototype.hasOwnProperty.call(state.answers, q.id)) return;
        const v = state.answers[q.id];
        const kept = kinds.choiceKept(q, v);
        if (JSON.stringify(kept) !== JSON.stringify(v)) state.answers[q.id] = kept;
      });
    });
  }

  function answeredCount(state: StudentPageState) {
    tidyChoices(state);
    return countedQuestions(state.data).filter(function (q) {
      return isComplete(q, state.answers[q.id]);
    }).length;
  }

  /* The first question marked with a star that is not answered in full,
     with the part it is on, or null. */
  function firstMissing(state: StudentPageState): { part: number; q: SqQuestion } | null {
    tidyChoices(state);
    const skip = noGoalQuestions(state.data);
    const parts = (state.data && state.data.parts) || [];
    for (let i = 0; i < parts.length; i++) {
      const qs = parts[i].questions || [];
      for (let j = 0; j < qs.length; j++) {
        const q = qs[j];
        if (skip[q.id] || q.kind === 'section' || !Kinds || !Kinds.required(q)) continue;
        if (!isComplete(q, state.answers[q.id])) return { part: i, q: q };
      }
    }
    return null;
  }

  /* The answers as submit takes them: only the answered ones. */
  function collect(state: StudentPageState): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    tidyChoices(state);
    allQuestions(state.data).forEach(function (q) {
      const v = state.answers[q.id];
      if (Kinds && isNewKind(q)) {
        const nv = Kinds.value(q, v);
        if (nv !== undefined) out[q.id] = nv;
        return;
      }
      if (!isAnswered(q, v)) return;
      if (q.kind === 'short_set') {
        out[q.id] = (v as string[]).map(function (x) {
          return String(x || '').trim();
        });
      } else if (typeof v === 'string') {
        out[q.id] = v.trim();
      } else {
        out[q.id] = v;
      }
    });
    return out;
  }

  /* ── Rendering ─────────────────────────────────────────────── */

  function progressHtml(state: StudentPageState) {
    const qs = countedQuestions(state.data);
    const done = answeredCount(state);
    const segs = qs.length <= 16 ? qs.length : 16;
    const lit = qs.length <= 16 ? done : Math.round((done / qs.length) * 16);
    let bar = '';
    for (let i = 0; i < segs; i++) bar += '<span' + (i < lit ? ' class="on"' : '') + '></span>';
    return (
      '<div class="sp-progress"><div class="sp-head-sub" id="sp-count">' +
      esc(done + ' of ' + qs.length + ' answered') +
      '</div><div class="sp-bar" aria-hidden="true">' +
      bar +
      '</div></div>'
    );
  }

  function renderConfirm(state: StudentPageState) {
    const d: SqData = state.data!;
    const first = (d.student && d.student.first_name) || '';
    const parts: { title: string; count?: number }[] = slipParts(d);
    const n = parts.reduce(function (sum, p) {
      return sum + (p.count || 0);
    }, 0);
    const minutes = Math.max(2, Math.round((n * 1.4) / 5) * 5 || 5);
    return (
      header(className(d.course), 'Student Questions') +
      '<main class="sp-main sp-main-center">' +
      '<section class="sp-card sp-hello">' +
      '<div class="sp-avatar" aria-hidden="true">' +
      esc(first.charAt(0).toUpperCase()) +
      '</div>' +
      '<h1 class="sp-big">Hi ' +
      esc(first) +
      '!</h1>' +
      '<p class="sp-lead">Is this you? Your teacher made these questions just for you.</p>' +
      '<div class="sp-will"><div class="sp-head-sub">You will answer</div><strong>' +
      esc(
        parts
          .map(function (p) {
            return p.title;
          })
          .join(' and '),
      ) +
      '</strong><div class="sp-head-sub">' +
      esc('About ' + minutes + ' minutes \u00b7 ' + n + ' question' + (n === 1 ? '' : 's')) +
      '</div></div>' +
      (d.check ? '<div class="sp-ident">' + identityFields(state) + '</div>' : '') +
      '</section>' +
      '<button type="button" class="sp-btn sp-btn-primary" data-act="start"' +
      (state.sending ? ' disabled' : '') +
      '>' +
      (state.sending ? 'Checking\u2026' : 'Yes, Start') +
      '</button>' +
      '<button type="button" class="sp-btn sp-btn-line" data-act="notme">No</button>' +
      codeBox(state, 'No camera? Type the code on your slip') +
      '</main>'
    );
  }

  /* One question's controls. */
  function textArea(id: string, value: string | undefined, rows: number, attrs: string) {
    return (
      '<textarea class="sp-text" id="' +
      esc(id) +
      '" rows="' +
      (rows || 2) +
      '"' +
      (attrs || '') +
      '>' +
      esc(value || '') +
      '</textarea>'
    );
  }

  function questionBody(q: SqQuestion, v: SqAnswer, course: string | undefined): string {
    const o = (q.options || {}) as SqOptions;
    const id = 'q-' + q.id;
    let html = '';
    if (q.kind === 'text') {
      html +=
        '<label class="sp-q" for="' +
        id +
        '">' +
        esc(promptText(q, course)) +
        (o.optional ? ' (Optional)' : '') +
        '</label>';
      html += textArea(id, v as string, 2, ' data-q="' + q.id + '" data-kind="text" maxlength="2000"');
      if ((o.starters || []).length) {
        html +=
          '<div class="sp-starters"><span>Start with:</span>' +
          (o.starters as string[])
            .map(function (s) {
              return (
                '<button type="button" class="sp-starter" data-act="starter" data-q="' +
                q.id +
                '" data-text="' +
                esc(s) +
                '">' +
                esc(s) +
                '</button>'
              );
            })
            .join('') +
          '</div>';
      }
      return html;
    }
    if (q.kind === 'short_set') {
      const labels = o.labels && o.labels.length ? o.labels : [''];
      const vals = Array.isArray(v) ? v : [];
      html += '<div class="sp-q" id="' + id + '">' + esc(promptText(q, course)) + '</div><div class="sp-shield">';
      labels.forEach(function (lab, i) {
        const fid = id + '-' + i;
        html +=
          '<div><label class="sp-sub-label" for="' +
          fid +
          '">' +
          esc(lab) +
          '</label><input class="sp-input" id="' +
          fid +
          '" maxlength="300" data-q="' +
          q.id +
          '" data-kind="short_set" data-i="' +
          i +
          '" value="' +
          esc(vals[i] || '') +
          '"></div>';
      });
      return html + '</div>';
    }
    if (q.kind === 'choice') {
      const picked = Array.isArray(v) ? v : [];
      const choices = (o.choices || []).slice();
      picked.forEach(function (p) {
        if (choices.indexOf(p) < 0) choices.push(p);
      });
      html += '<div class="sp-q" id="' + id + '">' + esc(promptText(q, course)) + '</div>';
      if (o.multiple === false && choices.length <= 3) {
        html +=
          '<div class="sp-seg" role="radiogroup" aria-labelledby="' +
          id +
          '" style="grid-template-columns:repeat(' +
          choices.length +
          ',minmax(0,1fr))">' +
          choices
            .map(function (c) {
              const on = picked.indexOf(c) >= 0;
              return (
                '<button type="button" class="sp-seg-btn" role="radio" aria-checked="' +
                on +
                '" data-act="choice" data-q="' +
                q.id +
                '" data-value="' +
                esc(c) +
                '">' +
                esc(c) +
                '</button>'
              );
            })
            .join('') +
          '</div>';
        return html;
      }
      const single = o.multiple === false;
      html +=
        '<div class="sp-chips"' +
        (single ? ' role="radiogroup" aria-labelledby="' + id + '"' : ' role="group" aria-labelledby="' + id + '"') +
        '>' +
        choices
          .map(function (c) {
            const on = picked.indexOf(c) >= 0;
            return (
              '<button type="button" class="sp-chip" ' +
              (single ? 'role="radio" aria-checked="' : 'aria-pressed="') +
              on +
              '" data-act="choice" data-q="' +
              q.id +
              '" data-value="' +
              esc(c) +
              '">' +
              esc(c) +
              '</button>'
            );
          })
          .join('') +
        (o.other
          ? '<button type="button" class="sp-chip" data-act="other-open" data-q="' + q.id + '">+ Another</button>'
          : '') +
        '</div>';
      if (o.other) {
        html +=
          '<div class="sp-other" hidden data-other="' +
          q.id +
          '"><label class="sp-vh" for="' +
          id +
          '-other">Another answer</label><input class="sp-input" id="' +
          id +
          '-other" maxlength="60"><button type="button" class="sp-btn sp-btn-quiet sp-btn-small" data-act="other-add" data-q="' +
          q.id +
          '">Add</button></div>';
      }
      return html;
    }
    if (q.kind === 'goal_status') {
      const gs = typeof v === 'string' ? v : '';
      html += '<div class="sp-q" id="' + id + '">' + esc(promptText(q, course)) + '</div>';
      html +=
        '<div class="sp-grid2" role="radiogroup" aria-labelledby="' +
        id +
        '">' +
        (o.choices || [])
          .map(function (c) {
            return (
              '<button type="button" class="sp-opt" role="radio" aria-checked="' +
              (gs === c) +
              '" data-act="pick" data-q="' +
              q.id +
              '" data-value="' +
              esc(c) +
              '">' +
              esc(c) +
              '</button>'
            );
          })
          .join('') +
        '</div>';
      return html;
    }
    if (q.kind === 'core_pick') {
      const cp = typeof v === 'string' ? v : '';
      const allowed = q.core_ids && q.core_ids.length ? q.core_ids : CORE_ORDER;
      html +=
        '<div class="sp-q" id="' +
        id +
        '">' +
        esc(promptText(q, course)) +
        '</div><div role="radiogroup" aria-labelledby="' +
        id +
        '" class="sp-core">';
      GROUPS.forEach(function (g) {
        const ids = CORE_ORDER.filter(function (k) {
          return CORE[k].group === g && allowed.indexOf(k) >= 0;
        });
        if (!ids.length) return;
        html +=
          '<div class="sp-pick-group"><div class="sp-tag">' +
          esc(g) +
          '</div><div class="sp-chips">' +
          ids
            .map(function (k) {
              return (
                '<button type="button" class="sp-pick" role="radio" aria-checked="' +
                (cp === k) +
                '" data-act="pick" data-q="' +
                q.id +
                '" data-value="' +
                k +
                '">' +
                esc(CORE[k].name) +
                '</button>'
              );
            })
            .join('') +
          '</div></div>';
      });
      return html + '</div>';
    }
    if (q.kind === 'scale4') {
      const sv = (v && typeof v === 'object' ? v : {}) as SqScaleAnswer;
      html += '<div class="sp-q">' + esc(promptText(q, course)) + '</div>';
      const cores = q.core_ids && q.core_ids.length ? q.core_ids : [null];
      cores.forEach(function (k) {
        const key = k || '_';
        const level = k ? ((sv.levels || {}) as Record<string, number>)[k] : sv.level;
        const why = k
          ? sv.why && typeof sv.why === 'object'
            ? sv.why[k]
            : ''
          : typeof sv.why === 'string'
            ? sv.why
            : '';
        const gid = id + '-' + key;
        html += '<div class="sp-core">';
        if (k && CORE[k]) {
          html +=
            '<div class="sp-core-name" id="' +
            esc(gid) +
            '">' +
            esc(CORE[k].name) +
            '</div><div class="sp-core-line">' +
            esc(CORE[k].line) +
            '</div>';
        }
        html +=
          '<div class="sp-grid4" role="radiogroup" aria-label="' +
          esc(k && CORE[k] ? CORE[k].name : promptText(q, course)) +
          '">' +
          STEPS.map(function (s, i) {
            return (
              '<button type="button" class="sp-opt" role="radio" data-step="' +
              (i + 1) +
              '" aria-checked="' +
              (level === i + 1) +
              '" data-act="step" data-q="' +
              q.id +
              '" data-core="' +
              esc(key) +
              '" data-value="' +
              (i + 1) +
              '">' +
              s +
              '</button>'
            );
          }).join('') +
          '</div>' +
          '<label class="sp-sub-label" for="' +
          esc(gid) +
          '-why">Why? One sentence.</label>' +
          textArea(
            gid + '-why',
            why,
            2,
            ' data-q="' + q.id + '" data-kind="why" data-core="' + esc(key) + '" maxlength="1000"',
          ) +
          '</div>';
      });
      return html;
    }
    return html;
  }

  // A choice's Other is chosen: pressed, or a typed answer kept (a draft brought back).
  function otherOn(state: StudentPageState, q: SqQuestion, v: SqAnswer): boolean {
    if (state.otherOn && Object.prototype.hasOwnProperty.call(state.otherOn, q.id)) return !!state.otherOn[q.id];
    return !!(Kinds && Kinds.otherText(q, v));
  }

  function questionCard(q: SqQuestion, v: SqAnswer, part: SqPart, course: string): string {
    if (Kinds && Kinds.owns(q, part)) {
      return Kinds.card(q, v, { prompt: promptText(q, course, part), other: otherOn(S, q, v) });
    }
    if (q.teacher_only) {
      return (
        '<section class="sp-card sp-card-private"><div class="sp-private-tag">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7a5900" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>' +
        '<span>Only your teacher sees this</span></div>' +
        questionBody(q, v, course) +
        '</section>'
      );
    }
    let tag = '';
    if (part.kind === 'about_me' && q.repeated_key) {
      tag = (q.repeated_key === 'better_at' ? 'Your course goal \u00b7 ' : '') + 'Asked again in January and June';
    }
    return (
      '<section class="sp-card">' +
      (tag ? '<div class="sp-tag">' + esc(tag) + '</div>' : '') +
      questionBody(q, v, course) +
      '</section>'
    );
  }

  /* The Goal Check-In in two cards: the course goal (from its goal status
     question) and the Core Competency goal (from its pick). */
  function goalSections(state: StudentPageState, part: SqPart) {
    const course = state.data!.course.name;
    const groups = goalGroups(part);
    return groups
      .map(function (g) {
        let html = '<section class="sp-card">';
        if (g.lead === 'goal_status' && !hasCourseGoal(state.data)) {
          // No goal to check on: say so instead of asking how it is going.
          return (
            html +
            '<h2 class="sp-h2">' +
            esc('My ' + course + ' Goal') +
            '</h2><p class="sp-note">' +
            esc('No ' + course + ' goal has been written yet.') +
            '</p></section>'
          );
        }
        if (g.lead === 'goal_status') {
          html += '<h2 class="sp-h2">' + esc('My ' + course + ' Goal') + '</h2>';
          const goal = state.data!.context && state.data!.context.course_goal;
          if (goal && goal.text) {
            html +=
              '<div class="sp-earlier"><div class="sp-tag">' +
              esc('You wrote in ' + fmtDate(goal.at, { month: 'long' })) +
              '</div><div>' +
              esc(goal.text) +
              '</div></div>';
          }
        } else if (g.lead === 'core_pick') {
          html += '<h2 class="sp-h2">My Core Competency Goal</h2>';
        }
        g.items.forEach(function (q) {
          html += questionBody(q, state.answers[q.id], course);
        });
        return html + '</section>';
      })
      .join('');
  }

  function reflectionIntro(part: SqPart) {
    const scale = (part.questions || []).filter(function (q) {
      return q.kind === 'scale4' && (q.core_ids || []).length;
    })[0];
    const groups: Record<string, boolean> = {};
    ((scale && scale.core_ids) || []).forEach(function (k) {
      if (CORE[k]) groups[CORE[k].group] = true;
    });
    const g = Object.keys(groups);
    const kicker = [g.length === 1 ? g[0] : '', part.grade ? 'Grade ' + part.grade : '']
      .filter(Boolean)
      .join(' \u00b7 ');
    return (
      '<section class="sp-card">' +
      (kicker ? '<div class="sp-kicker">' + esc(kicker) + '</div>' : '') +
      '<h1 class="sp-h1">' +
      esc(part.theme || part.title) +
      '</h1><p class="sp-note">This is about you, not your marks. Your family will see what you write here.</p></section>'
    );
  }

  function renderPart(state: StudentPageState) {
    const d: SqData = state.data!;
    const part: SqPart = d.parts[state.part];
    const course = d.course.name;
    let body = '';
    tidyChoices(state);
    if (state.preview) body += '<p class="sp-preview-note" role="note">This is a preview. Nothing is sent.</p>';
    if (part.kind === 'core_reflection') body += reflectionIntro(part);
    if (part.kind === 'custom' && Kinds) body += Kinds.intro(part);
    if (part.kind === 'goal_checkin') {
      body += goalSections(state, part);
    } else {
      (part.questions || []).forEach(function (q) {
        body += questionCard(q, state.answers[q.id], part, course);
      });
    }
    const last = state.part === d.parts.length - 1;
    const next = d.parts[state.part + 1];
    const nextLabel = next ? 'Next: ' + (next.kind === 'goal_checkin' ? 'My Goals' : next.title) : '';
    const title = part.kind === 'goal_checkin' && state.part > 0 ? d.parts[0].title : part.title;
    return (
      header(title, course, progressHtml(state)) +
      '<main class="sp-main">' +
      body +
      '</main>' +
      '<footer class="sp-foot">' +
      (state.message ? '<p class="sp-msg" role="alert">' + esc(state.message) + '</p>' : '') +
      '<div class="sp-foot-row' +
      (state.preview && state.part === 0 ? ' sp-foot-one' : '') +
      '">' +
      // A preview's first part has nowhere to go back to.
      (state.preview && state.part === 0
        ? ''
        : '<button type="button" class="sp-btn sp-btn-quiet" data-act="back">Back</button>') +
      (last
        ? '<button type="button" class="sp-btn sp-btn-primary" data-act="send"' +
          (state.sending ? ' disabled' : '') +
          '>' +
          (state.sending ? 'Sending\u2026' : 'Submit Reflection') +
          '</button>'
        : '<button type="button" class="sp-btn sp-btn-primary" data-act="next">' + esc(nextLabel) + '</button>') +
      '</div></footer>'
    );
  }

  function renderSent(state: StudentPageState) {
    const d: SqData = state.data!;
    const first = (d.student && d.student.first_name) || '';
    const reflection = d.parts.some(function (p) {
      return p.kind === 'core_reflection';
    });
    return (
      header(d.parts[0].title, d.course.name) +
      '<main class="sp-main sp-main-center sp-main-middle">' +
      '<section class="sp-card sp-hello"><div class="sp-avatar sp-avatar-done" aria-hidden="true">' +
      '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#166534" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"></path></svg></div>' +
      '<h1 class="sp-big">Submitted</h1>' +
      '<p class="sp-lead">' +
      esc('Thanks' + (first ? ', ' + first : '') + '. You can close this page now.') +
      '</p>' +
      (reflection
        ? '<p class="sp-note">Talk with your family about what you wrote. It will be part of your report.</p>'
        : '') +
      (state.preview
        ? '<p class="sp-note">This is a preview. Nothing was sent.</p>'
        : state.demo
          ? '<p class="sp-note">This was Demo Mode. Nothing was sent.</p>'
          : '') +
      (state.back
        ? '<button type="button" class="sp-btn sp-btn-primary" data-act="page-back">Back to Page</button>'
        : '') +
      '</section></main>'
    );
  }

  /* ── Answers ───────────────────────────────────────────────── */

  function setAnswer(state: StudentPageState, q: SqQuestion, el: SqInput) {
    const id = q.id;
    const kind = el.dataset.kind;
    if (kind === 'text') {
      state.answers[id] = el.value;
    } else if (kind === 'short_set') {
      const arr = Array.isArray(state.answers[id]) ? (state.answers[id] as string[]).slice() : [];
      const n = ((q.options || {}).labels || ['']).length;
      while (arr.length < n) arr.push('');
      arr[Number(el.dataset.i)] = el.value;
      state.answers[id] = arr;
    } else if (kind === 'date') {
      state.answers[id] = el.value;
    } else if (kind === 'other') {
      setOther(state, q, el.value);
    } else if (kind === 'select') {
      const v = el.value;
      const ons = state.otherOn || (state.otherOn = {});
      if (Kinds && v === Kinds.OTHER) {
        ons[id] = true;
        state.answers[id] = [];
      } else {
        ons[id] = false;
        state.answers[id] = v ? [v] : [];
      }
    } else if (kind === 'why') {
      const cur: SqScaleAnswer = Object.assign({}, (state.answers[id] || {}) as SqScaleAnswer);
      if (el.dataset.core === '_') cur.why = el.value;
      else
        cur.why = Object.assign({}, typeof cur.why === 'object' && cur.why ? cur.why : {}, {
          [el.dataset.core]: el.value,
        });
      state.answers[id] = cur;
    }
  }

  function toggleChoice(state: StudentPageState, q: SqQuestion, value: string) {
    const single = (q.options || {}).multiple === false;
    let cur = Array.isArray(state.answers[q.id]) ? (state.answers[q.id] as string[]).slice() : [];
    const at = cur.indexOf(value);
    if (single) cur = at >= 0 ? [] : [value];
    else if (at >= 0) cur.splice(at, 1);
    else cur.push(value);
    state.answers[q.id] = cur;
  }

  /* A teacher-built reflection's choice pressed. One answer: that one, or
     none when pressed again (Other goes). Many: it joins or leaves, the
     typed Other kept. */
  function pickChoice(state: StudentPageState, q: SqQuestion, value: string) {
    if (!Kinds) return;
    const single = (q.options || {}).multiple === false;
    const list = Kinds.choicesOf(q);
    const cur = Array.isArray(state.answers[q.id]) ? (state.answers[q.id] as string[]).slice() : [];
    if (single) {
      (state.otherOn || (state.otherOn = {}))[q.id] = false;
      state.answers[q.id] = cur.indexOf(value) >= 0 ? [] : [value];
      return;
    }
    const at = cur.indexOf(value);
    if (at >= 0) cur.splice(at, 1);
    else if (list.indexOf(value) >= 0) cur.push(value);
    state.answers[q.id] = cur;
  }

  // Other pressed: chosen (one answer: the choices go) or not (the typed answer goes).
  function toggleOther(state: StudentPageState, q: SqQuestion): boolean {
    if (!Kinds) return false;
    const ons = state.otherOn || (state.otherOn = {});
    const on = !otherOn(state, q, state.answers[q.id]);
    ons[q.id] = on;
    const single = (q.options || {}).multiple === false;
    const list = Kinds.choicesOf(q);
    const cur = (Array.isArray(state.answers[q.id]) ? state.answers[q.id] : []) as string[];
    state.answers[q.id] =
      on && single
        ? []
        : cur.filter(function (x) {
            return list.indexOf(x) >= 0;
          });
    return on;
  }

  /* The typed Other, up to 60, in place of any typed before; nothing typed,
     nothing kept. Typed the same as a listed choice (any case), it is that
     choice picked and Other goes off. */
  function setOther(state: StudentPageState, q: SqQuestion, text: string) {
    if (!Kinds) return;
    const list = Kinds.choicesOf(q);
    const single = (q.options || {}).multiple === false;
    const cur = ((Array.isArray(state.answers[q.id]) ? state.answers[q.id] : []) as string[]).filter(function (x) {
      return !single && list.indexOf(x) >= 0;
    });
    const t = String(text || '')
      .trim()
      .slice(0, 60);
    const hit = Kinds.listedChoice(q, t);
    const ons = state.otherOn || (state.otherOn = {});
    if (hit) {
      if (cur.indexOf(hit) < 0) cur.push(hit);
      ons[q.id] = false;
    } else {
      if (t) cur.push(t);
      ons[q.id] = true;
    }
    state.answers[q.id] = cur;
  }

  // A rating pressed: that number, or none when pressed again.
  function setRating(state: StudentPageState, q: SqQuestion, n: number) {
    if (state.answers[q.id] === n) delete state.answers[q.id];
    else state.answers[q.id] = n;
  }

  // A likert statement's column pressed: that one, or none when pressed again.
  function setLikert(state: StudentPageState, q: SqQuestion, si: number, choice: string) {
    if (!Kinds) return;
    const s = Kinds.statementsOf(q)[si];
    if (s == null) return;
    const cur: Record<string, string> = Object.assign(
      {},
      (state.answers[q.id] && typeof state.answers[q.id] === 'object' ? state.answers[q.id] : {}) as Record<
        string,
        string
      >,
    );
    if (cur[s] === choice) delete cur[s];
    else cur[s] = choice;
    state.answers[q.id] = cur;
  }

  // A ranking's row moved one place up (-1) or down (+1); from then on it is the student's order.
  function moveRank(state: StudentPageState, q: SqQuestion, i: number, dir: number): number {
    if (!Kinds) return -1;
    const order = Kinds.rankOrder(q, state.answers[q.id]);
    const j = i + dir;
    if (i < 0 || i >= order.length || j < 0 || j >= order.length) return -1;
    const t = order[i];
    order[i] = order[j];
    order[j] = t;
    state.answers[q.id] = order;
    return j;
  }

  function setStep(state: StudentPageState, q: SqQuestion, core: string, step: number) {
    const cur: SqScaleAnswer = Object.assign({}, (state.answers[q.id] || {}) as SqScaleAnswer);
    if (core === '_') cur.level = cur.level === step ? undefined : step;
    else {
      const lv = Object.assign({}, cur.levels || {});
      if (lv[core] === step) delete lv[core];
      else lv[core] = step;
      cur.levels = lv;
    }
    state.answers[q.id] = cur;
  }

  /* ── Flow ──────────────────────────────────────────────────── */

  function send() {
    if (S.sending) return Promise.resolve();
    // A question marked with a star and not answered: say so, and go to it.
    const miss = firstMissing(S);
    if (miss) {
      S.message = STARRED;
      S.part = miss.part;
      paint();
      focusQuestion(miss.q);
      return Promise.resolve();
    }
    const answers = collect(S);
    if (!Object.keys(answers).length) {
      S.message = MESSAGES.empty;
      paint();
      return Promise.resolve();
    }
    if (S.demo) {
      S.screen = 'sent';
      S.message = '';
      paint();
      return Promise.resolve();
    }
    if (S.cardForm) return sendFromCard(answers);
    return Promise.resolve();
  }

  /* Opened from a real card's page (S4-F4): `answer` through the card's
     session (app.js's askClass), once. There is no token to renew, so no
     second try: a refusal says why and the answers stay on screen.
     Answered already (`already_sent`) is as good as sent. */
  function sendFromCard(answers: Record<string, unknown>) {
    const state = S;
    const form = S.cardForm;
    S.sending = true;
    S.message = '';
    paint();
    const body = { questionnaire_id: form!.id, answers: answers };
    return (StudentPage as StudentPageFull).askClass('answer', body, form!.student).then(function (res) {
      if (S !== state || S.cardForm !== form || S.screen !== 'part') return;
      S.sending = false;
      if ((res && res.ok === true) || (res && res.error === 'already_sent')) {
        clearDraft();
        S.screen = 'sent';
        S.message = '';
        paint();
        (StudentPage as StudentPageFull).formSent(form!, res);
        return;
      }
      if ((StudentPage as StudentPageFull).formSessionOver('answer', res))
        return (StudentPage as StudentPageFull).sessionRefused(res);
      S.message = (StudentPage as StudentPageFull).formMessage(
        'answer',
        res && res.ok === false ? res : { ok: false, error: 'network' },
      );
      paint();
    });
  }

  function questionById(id: string) {
    return (
      allQuestions(S.data).find(function (q) {
        return q.id === id;
      }) || null
    );
  }

  /* Every starred question answered now: "Answer the questions marked
     with a star first." has done its job and goes. */
  function starsDone() {
    if (!S || S.message !== STARRED || firstMissing(S)) return;
    S.message = '';
    const m = root && root.querySelector('.sp-foot .sp-msg');
    if (m) m.remove();
  }
  // An answer changed by a press: the star message checked, the draft kept.
  function kept() {
    starsDone();
    saveDraft();
  }

  function updateCount() {
    starsDone();
    const box = root && root.querySelector('.sp-progress');
    if (!box) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = progressHtml(S);
    box.replaceWith(tmp.firstChild as ChildNode);
  }

  function onClick(act: string, el: SqEl) {
    const q = el.dataset.q ? questionById(el.dataset.q) : null;
    if (act === 'start' && S.data && S.data.check) {
      verifyIdentity();
    } else if (act === 'start') {
      S.screen = 'part';
      S.part = 0;
      paint();
      window.scrollTo(0, 0);
    } else if (act === 'next') {
      S.part = Math.min(S.part + 1, S.data!.parts.length - 1);
      S.message = '';
      saveDraft();
      paint();
      window.scrollTo(0, 0);
    } else if (act === 'back') {
      S.message = '';
      if (S.part > 0) S.part -= 1;
      // Opened from a card's page (S4-F4): the first part's Back goes back to that page, the draft kept first.
      else if (S.back && (StudentPage as StudentPageFull).pageBack) {
        saveDraft();
        return (StudentPage as StudentPageFull).pageBack();
      } else S.screen = 'confirm';
      saveDraft();
      paint();
      window.scrollTo(0, 0);
    } else if (act === 'send') {
      send();
    } else if (act === 'choice' && q) {
      toggleChoice(S, q, el.dataset.value);
      saveDraft();
      paint('[data-act="choice"][data-q="' + q.id + '"][data-value="' + cssEsc(el.dataset.value) + '"]');
    } else if (act === 'pick' && q) {
      S.answers[q.id] = S.answers[q.id] === el.dataset.value ? '' : el.dataset.value;
      saveDraft();
      paint('[data-act="pick"][data-q="' + q.id + '"][data-value="' + cssEsc(el.dataset.value) + '"]');
    } else if (act === 'step' && q) {
      setStep(S, q, el.dataset.core, Number(el.dataset.value));
      saveDraft();
      paint(
        '[data-act="step"][data-q="' +
          q.id +
          '"][data-core="' +
          el.dataset.core +
          '"][data-value="' +
          el.dataset.value +
          '"]',
      );
    } else if (act === 'starter' && q) {
      const box = root.querySelector('#q-' + q.id) as HTMLTextAreaElement | null;
      const cur = ((S.answers[q.id] || '') as string).replace(/\s+$/, '');
      const add = el.dataset.text.replace(/\u2026$/, '').trim() + ' ';
      S.answers[q.id] = cur ? cur + '\n' + add : add;
      if (box) {
        box.value = S.answers[q.id] as string;
        grow(box);
        box.focus();
        box.setSelectionRange(box.value.length, box.value.length);
      }
      saveDraft();
      updateCount();
    } else if (act === 'other-open' && q) {
      const row = root.querySelector('[data-other="' + q.id + '"]') as HTMLElement | null;
      if (row) {
        row.hidden = false;
        (row.querySelector('input') as HTMLInputElement).focus();
      }
    } else if (act === 'other-add' && q) {
      const input = root.querySelector('#q-' + q.id + '-other') as HTMLInputElement | null;
      const val = input ? input.value.trim().slice(0, 60) : '';
      if (val) {
        const list = Array.isArray(S.answers[q.id]) ? (S.answers[q.id] as string[]).slice() : [];
        if (list.indexOf(val) < 0) list.push(val);
        S.answers[q.id] = list;
        saveDraft();
        paint('[data-act="other-open"][data-q="' + q.id + '"]');
      }
    } else if (act === 'kc-pick' && q && Kinds) {
      pickChoice(S, q, el.dataset.value);
      kept();
      paint('[data-act="kc-pick"][data-q="' + cssEsc(q.id) + '"][data-value="' + cssEsc(el.dataset.value) + '"]');
    } else if (act === 'kc-other' && q && Kinds) {
      const on = toggleOther(S, q);
      kept();
      paint(on ? '#q-' + cssId(q.id) + '-other' : '[data-act="kc-other"][data-q="' + cssEsc(q.id) + '"]');
    } else if (act === 'rate' && q && Kinds) {
      setRating(S, q, Number(el.dataset.value));
      kept();
      paint('[data-act="rate"][data-q="' + cssEsc(q.id) + '"][data-value="' + Number(el.dataset.value) + '"]');
    } else if (act === 'likert' && q && Kinds) {
      setLikert(S, q, Number(el.dataset.s), el.dataset.value);
      kept();
      paint(
        '[data-act="likert"][data-q="' +
          cssEsc(q.id) +
          '"][data-s="' +
          Number(el.dataset.s) +
          '"][data-value="' +
          cssEsc(el.dataset.value) +
          '"]',
      );
    } else if ((act === 'rank-up' || act === 'rank-down') && q && Kinds) {
      const dir = act === 'rank-up' ? -1 : 1;
      const before = rankTops(q);
      const to = moveRank(S, q, Number(el.dataset.i), dir);
      if (to < 0) return;
      kept();
      paint();
      glide(q, before);
      // The focus stays on the row moved: the same arrow, or the other one at either end.
      const sel = '[data-q="' + cssEsc(q.id) + '"][data-i="' + to + '"]';
      const btn = (root.querySelector('[data-act="' + act + '"]' + sel) ||
        root.querySelector('.sp-rq-move' + sel)) as HTMLElement | null;
      if (btn) btn.focus({ preventScroll: true });
    }
  }

  // An id as a CSS selector part (ids are uuids, or the builder's own: letters, digits, - and _).
  function cssId(id: string) {
    return String(id).replace(/[^\w-]/g, '\\$&');
  }

  /* Each row of a ranking glides from where it was to its new place
     (about 200 ms); nothing fades. With Reduce Motion the rows that moved fade
     up in their new places instead. Read before the page is drawn again. */
  function rankTops(q: SqQuestion): Record<string, number> {
    const out: Record<string, number> = {};
    const list = (root && root.querySelector('[data-rank-q="' + cssEsc(q.id) + '"]')) as HTMLElement | null;
    if (!list || typeof list.querySelectorAll !== 'function') return out;
    list.querySelectorAll('li[data-rank]').forEach(function (li) {
      if (typeof li.getBoundingClientRect === 'function')
        out[li.getAttribute('data-rank') as string] = li.getBoundingClientRect().top;
    });
    return out;
  }
  function glide(q: SqQuestion, before: Record<string, number>) {
    const still =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const list = (root && root.querySelector('[data-rank-q="' + cssEsc(q.id) + '"]')) as HTMLElement | null;
    if (!list) return;
    const moved: HTMLElement[] = [];
    (list.querySelectorAll('li[data-rank]') as NodeListOf<HTMLElement>).forEach(function (li) {
      const was = before[li.getAttribute('data-rank') as string];
      if (was == null || typeof li.getBoundingClientRect !== 'function') return;
      const now = li.getBoundingClientRect();
      /* The screen's pixels to the row's own: at a Text Size the page is
         zoomed, and a transform is drawn at the zoom (1 when not zoomed). */
      const scale = li.offsetHeight > 0 && now.height > 0 ? now.height / li.offsetHeight : 1;
      const dy = (was - now.top) / scale;
      if (!dy) return;
      if (still) return void (window.MotionSafety && window.MotionSafety.fade(li));
      li.style.transition = 'none';
      li.style.transform = 'translateY(' + dy + 'px)';
      moved.push(li);
    });
    if (!moved.length) return;
    void list.offsetHeight; // the old places drawn first
    moved.forEach(function (li) {
      li.style.transition = 'transform 200ms ease-out';
      li.style.transform = '';
    });
  }

  /* The focus on a question: its first box, the chosen choice or the
     first, or its first button. */
  function focusQuestion(q: SqQuestion) {
    const box = root && root.querySelector('[data-qbox="' + cssEsc(q.id) + '"]');
    if (!box) return;
    const el = (box.querySelector('input, textarea, select') ||
      box.querySelector('[role="radio"][tabindex="0"]') ||
      box.querySelector('button')) as HTMLElement | null;
    if (el && el.focus) el.focus({ preventScroll: false });
  }

  function cssEsc(s: string) {
    return String(s).replace(/["\\]/g, '\\$&');
  }

  function onInput(el: SqInput) {
    if (!el.dataset || !el.dataset.q) return;
    const q = questionById(el.dataset.q);
    if (!q) return;
    // A menu is read when its choice is made (onChange): choosing Other opens its box.
    if (el.dataset.kind === 'select') return;
    setAnswer(S, q, el);
    if (el.tagName === 'TEXTAREA') grow(el);
    // Kept once the student pauses (student.js): not every key turns every answer into text.
    (StudentPage.saveDraftSoon || saveDraft)();
    updateCount();
  }

  // A menu chosen, or a date picked (a date also says so as it is typed: onInput).
  function onChange(el: SqInput) {
    if (!el.dataset || !el.dataset.q || !S || S.screen !== 'part') return;
    const q = questionById(el.dataset.q);
    if (!q || !Kinds) return;
    if (el.dataset.kind === 'date') return onInput(el);
    if (el.dataset.kind !== 'select') return;
    const was = otherOn(S, q, S.answers[q.id]);
    setAnswer(S, q, el);
    kept();
    const now = otherOn(S, q, S.answers[q.id]);
    if (was !== now) paint(now ? '#q-' + cssId(q.id) + '-other' : '#q-' + cssId(q.id));
    else updateCount();
  }

  /* ── Preview as a Student (docs/plans/reflect-plan.md) ─────── */

  function str(v: unknown) {
    return typeof v === 'string' ? v : '';
  }

  /* The teacher's builder leaves its draft under PREVIEW_KEY and opens
     #preview-reflection. It is read once and removed. A reflection in the
     shape the `form` route gives, or null for nothing to preview. */
  function readPreview(): SqData | null {
    let d = null as SqDraft | null;
    try {
      const raw = localStorage.getItem(PREVIEW_KEY);
      localStorage.removeItem(PREVIEW_KEY);
      d = JSON.parse(raw || 'null');
    } catch (e) {
      d = null;
    }
    if (!d || typeof d !== 'object' || !Array.isArray(d.questions)) return null;
    const seen: Record<string, boolean> = {};
    const questions = d.questions
      .filter(function (q) {
        return q && typeof q === 'object' && str(q.kind) && str(q.prompt).trim();
      })
      .map(function (q, i) {
        let id = String(q.id == null ? '' : q.id).replace(/[^\w-]/g, '');
        if (!id || seen[id]) id = 'preview-' + (i + 1);
        seen[id] = true;
        return {
          id: id,
          kind: q.kind,
          prompt: q.prompt,
          options: q.options && typeof q.options === 'object' ? q.options : {},
          core_ids: [],
          teacher_only: false,
        };
      });
    return {
      ok: true,
      token: 'preview',
      student: { first_name: '' },
      course: { name: str(d.course && d.course.name) || 'Your Class' },
      parts: [
        {
          id: 'preview',
          kind: 'custom',
          title: str(d.title).trim() || 'Untitled Reflection',
          theme: str(d.description),
          questions: questions,
        },
      ],
      context: {},
    };
  }

  function renderPreviewNone() {
    return (
      header('Preview', 'FullVision') +
      '<main class="sp-main sp-main-center"><section class="sp-card sp-hello">' +
      '<h1 class="sp-big">Nothing to Preview</h1>' +
      '<p class="sp-lead" role="alert">There is nothing to preview. Open Preview as a Student from the reflection you are building.</p>' +
      '</section></main>'
    );
  }

  // #preview-reflection: the draft on the answering screens, nothing asked and nothing sent.
  function startPreview(hash: string) {
    if (!/^preview-reflection$/i.test(hash || '')) return false;
    S.demo = true;
    S.preview = true;
    S.data = readPreview();
    S.part = 0;
    S.answers = {};
    S.otherOn = {};
    S.screen = S.data ? 'part' : 'previewnone';
    if (typeof document !== 'undefined') document.title = 'Preview — FullVision';
    paint(S.data ? 'h1' : null);
    return true;
  }

  /* ── Demo Mode's reflections ───────────────────────────────── */

  const DEMO_CUSTOM_ID = 'demo-q-unit2';
  const UNIT2 = {
    title: 'Unit 2 Exit Reflection',
    description: 'A few questions about how the unit went. About 5 minutes.',
  };

  /* Reflect's list (app.js's demoForms): the ready-made November
     Reflection, the teacher-built Unit 2 Exit Reflection, About Me sent,
     March coming up. `isoDay(offset)` is the device's day, offset. */
  function demoFormList(isoDay: (offset: number) => string) {
    return {
      questionnaires: [
        {
          id: 'demo-q-reflection',
          title: 'November Reflection',
          description: 'Core Competencies and your goal check-in',
          minutes: 10,
          state: 'open',
          closes_on: isoDay(9),
        },
        { id: DEMO_CUSTOM_ID, title: UNIT2.title, description: UNIT2.description, state: 'open' },
        { id: 'demo-q-about', title: 'About Me', state: 'sent', sent_at: isoDay(-58) + 'T20:15:00Z' },
        { id: 'demo-q-march', title: 'March Reflection', state: 'not_open_yet', opens_on: isoDay(112) },
      ],
    };
  }

  // Which sample Start opens (student.js's demoData).
  function demoFormKind(id: string) {
    return id === DEMO_CUSTOM_ID ? 'custom' : 'reflection';
  }

  /* The teacher-built sample, as the `form` route gives it: board 5's five
     questions, then a Section Heading and a Date, so every new kind can be
     tried. */
  function demoCustom(): SqData {
    const q = function (n: number, kind: string, prompt: string, options: SqOptions): SqQuestion {
      return { id: 'demo-unit2-' + n, kind: kind, prompt: prompt, options: options, core_ids: [], teacher_only: false };
    };
    return {
      ok: true,
      token: 'demo',
      student: { first_name: 'Cece' },
      course: { name: 'Science 8', block: 'B' },
      parts: [
        {
          id: 'demo-unit2',
          kind: 'custom',
          title: UNIT2.title,
          theme: UNIT2.description,
          closes_on: null,
          grade: null,
          questions: [
            q(1, 'text', 'What is one thing you understand better after this unit?', { required: true }),
            q(2, 'rating', 'How confident are you balancing chemical equations?', {
              required: true,
              levels: 5,
              low: 'Not Yet',
              high: 'Could Teach It',
            }),
            q(3, 'choice', 'Which helped you learn the most?', {
              required: true,
              choices: ['Labs', 'Notes', 'Practice Questions', 'Group Work'],
              multiple: false,
              other: true,
            }),
            q(4, 'likert', 'How often did you do each of these?', {
              statements: [
                'I asked questions when I was stuck',
                'I checked my work before handing it in',
                'I helped someone in my group',
              ],
              choices: ['Never', 'Sometimes', 'Usually', 'Always'],
            }),
            q(5, 'ranking', 'Put these in order, from most to least helpful.', {
              choices: ['Labs', 'Notes', 'Practice Questions'],
            }),
            q(6, 'section', 'Before You Go', { subtitle: 'One last question about your lab report.' }),
            q(7, 'date', 'When will you finish your lab report?', { subtitle: 'Pick the day you plan to hand it in.' }),
          ],
        },
      ],
      context: {},
    };
  }

  (StudentPage as StudentPageFull).demoFormList = demoFormList;
  (StudentPage as StudentPageFull).demoFormKind = demoFormKind;
  (StudentPage as StudentPageFull & SqPageExtras).demoCustom = demoCustom;

  StudentPage.addScreens({
    file: 'questionnaire',
    render: { confirm: renderConfirm, part: renderPart, sent: renderSent, previewnone: renderPreviewNone },
    click: onClick,
    input: onInput,
    change: onChange,
    start: startPreview,
    share: function (state: StudentPageState, el: HTMLElement) {
      S = state;
      root = el;
    },
    test: {
      collect: collect,
      isAnswered: isAnswered,
      answeredCount: answeredCount,
      setAnswer: setAnswer,
      toggleChoice: toggleChoice,
      setStep: setStep,
      isComplete: isComplete,
      firstMissing: firstMissing,
      pickChoice: pickChoice,
      toggleOther: toggleOther,
      setOther: setOther,
      setRating: setRating,
      setLikert: setLikert,
      moveRank: moveRank,
      readPreview: readPreview,
      demoCustom: demoCustom,
      PREVIEW_KEY: PREVIEW_KEY,
    },
  });
})();
