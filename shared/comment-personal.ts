// @ts-check
/* comment-personal.js — the teacher's own comment sentences (plan PR 10,
   "The personal bank"; migrations/20261031_comment_template.sql).

   After a comment is approved on the Term Questionnaire, each sentence the
   teacher wrote or changed is split out, the student's details are swapped
   for the bank's slots (the name and pronouns, an assignment title, a
   competency, the proficiency word, a count), and the template is bound to
   the condition that was true for that student: the part of the comment it
   sat in, the bank sentence it replaced (its `when`, `needs` and claims),
   the competencies that sentence was about, and the kind of class.

   A sentence is left out when it names another student, has a word on the
   health and designation list, a date, a quotation, a one-time marker
   ("on Tuesday"), or a capitalised word FullVision does not know; when it
   is under six or over 20 words; when the vocabulary lint
   (shared/comment-lint.ts) flags it; or when it is nearly a sentence the
   shared bank, the teacher's bank or another suggestion already has.

   Nothing enters the bank until the teacher keeps it in "Suggested for Your Bank", shown once after a class's last
   comment is approved. The bank fills only from comments approved in FullVision; there is no import of past comments.
   Kept sentences are installed into COMMENT_BANK marked `mine`, so Generate ranks them above the shared bank when
   their condition holds (CommentBank.draft), verify() checks them like any bank sentence, and Browse Sentences marks
   them "Yours".

   Storage: the device copy (gb-comment-templates) and the server table through window.v2 (save and delete go
   through the outbox with an idempotency key). In Demo Mode everything stays on this computer. A failed list (no
   table yet, offline, signed out) leaves the device copy, which is empty until something is kept. */
import { commentSource } from './comment-source.ts';
import { SkillWords } from './comment-skill-words.ts';

export const PersonalBank = (function () {
  'use strict';

  const MIN_WORDS = 6;
  const MAX_WORDS = 20;
  const NEAR = 0.8;

  function _R() {
    return window.CommentRealiser;
  }
  function _reEsc(s: unknown): string {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* ── What is left out ──────────────────────────────────────────────── */

  // Health, designation and support-service words: private to the student,
  // never in a sentence offered for others. With the BC designations' names
  // (shared/constants.js) added below.
  const PRIVATE = [
    'counsellor',
    'counselor',
    'counselling',
    'counseling',
    'IEP',
    'designation',
    'designated',
    'diagnosis',
    'diagnosed',
    'ADHD',
    'autism',
    'autistic',
    'ASD',
    'anxiety',
    'anxious',
    'depression',
    'depressed',
    'mental health',
    'mental illness',
    'medication',
    'medicine',
    'medical',
    'doctor',
    'nurse',
    'hospital',
    'illness',
    'sick',
    'surgery',
    'injury',
    'injured',
    'concussion',
    'therapy',
    'therapist',
    'psychologist',
    'psychiatrist',
    'psycho-educational',
    'psychoeducational',
    'learning disability',
    'dyslexia',
    'dyslexic',
    'dysgraphia',
    'dyscalculia',
    'special education',
    'special needs',
    'ELL',
    'ESL',
    'EAL',
    'English language learner',
    'gifted',
    'disorder',
    'disability',
    'disabled',
    'deaf',
    'hard of hearing',
    'blind',
    'visual impairment',
    'wheelchair',
    'seizure',
    'epilepsy',
    'diabetes',
    'asthma',
    'allergy',
    'allergies',
    'pregnant',
    'pregnancy',
    'behaviour plan',
    'behavior plan',
    'education assistant',
    'learning support',
    'resource room',
    'social worker',
  ];
  function _privateWords() {
    const out = PRIVATE.slice();
    if (typeof BC_DESIGNATIONS !== 'undefined') {
      Object.keys(BC_DESIGNATIONS).forEach(function (k) {
        String(BC_DESIGNATIONS[k].name || '')
          .split(/\s*[/–-]\s*/)
          .forEach(function (n) {
            n = n.trim();
            if (n && out.indexOf(n) < 0) out.push(n);
          });
      });
    }
    return out;
  }
  // Codes and short forms match as written (ADHD, ELL); words in any case.
  function _privateHit(text: string): string {
    const words = _privateWords();
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const flags = /^[A-Z]{2,5}$/.test(w) ? '' : 'i';
      const m = String(text).match(new RegExp('(^|[^A-Za-zÀ-ɏ])(' + _reEsc(w) + ')(?![A-Za-zÀ-ɏ])', flags));
      if (m) return m[2];
    }
    return '';
  }

  const MONTHS = 'January|February|March|April|June|July|August|September|October|November|December';
  const MONTHS_SHORT = 'Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec';
  const WEEKDAYS = 'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday';
  // One day or one week, not the term: "on Tuesday", "yesterday", "the
  // field trip", "on October 21".
  const ONE_TIME = [
    new RegExp('\\b(?:' + WEEKDAYS + ')s?\\b'),
    new RegExp('\\bon (?:the )?(?:' + MONTHS + '|May|' + MONTHS_SHORT + ')\\b'),
    /\b(?:yesterday|today|tomorrow|tonight)\b/i,
    /\b(?:this|last|next|that) (?:morning|afternoon|evening|week|weekend|month)\b/i,
    /\b(?:the other day|that day|field trip)\b/i,
  ];
  const DATES = [
    new RegExp('\\b(?:' + MONTHS + ')\\b'),
    /\bMay\.? \d/,
    new RegExp('\\b(?:' + MONTHS_SHORT + ')\\.? \\d{1,2}\\b'),
    /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/,
    /\b\d{4}-\d{1,2}-\d{1,2}\b/,
    /\b(?:19|20)\d{2}\b/,
  ];
  function _oneTime(text: string): boolean {
    return ONE_TIME.some(function (re) {
      return re.test(text);
    });
  }
  function _date(text: string): boolean {
    return DATES.some(function (re) {
      return re.test(text);
    });
  }

  /* The first of a set of names the text holds as a whole word, as written
     (with its capital). One-letter entries are left to _initialIn: from a
     flat list there is no telling a first name "J" from a last initial. */
  function _nameIn(text: string, names: unknown[]): string {
    for (let i = 0; i < names.length; i++) {
      const n = String(names[i] || '').trim();
      if (n.length < 2) continue;
      const re = new RegExp('(^|[^A-Za-zÀ-ɏ])' + _reEsc(n) + '(?![A-Za-zÀ-ɏ])');
      if (re.test(text)) return n;
    }
    return '';
  }

  /* A classmate with a one-letter name, from the class roster (the class's
     real names, never the flat list): a one-letter first or preferred name
     as a capital standing alone ("J", "J’s"; not "O’Brien"), or a one-letter
     last name written as an initial with a period after their first name
     ("Sam B."). A last initial alone never counts, so "Part B", "an A" and a
     sentence that starts with "A" are not blocked. own: the student's own
     names. */
  function _initialIn(text: string, classmates: CpStudent[], own: string[]): string {
    const letter = function (n: string) {
      return n.length === 1 && /^[A-ZÀ-Þ]$/.test(n) && own.indexOf(n) < 0;
    };
    const alone = "(?![A-Za-zÀ-ɏ])(?![-'’](?!s(?![A-Za-zÀ-ɏ]))[A-Za-zÀ-ɏ])";
    for (let i = 0; i < classmates.length; i++) {
      const s = classmates[i] || {};
      const firsts = [s.preferred, s.preferredName, s.firstName]
        .map(function (n) {
          return String(n || '').trim();
        })
        .filter(Boolean);
      const last = String(s.lastName || '').trim();
      for (let k = 0; k < firsts.length; k++) {
        const n = firsts[k];
        if (letter(n) && new RegExp("(^|[^A-Za-zÀ-ɏ'’-])" + _reEsc(n) + alone).test(text)) return n;
        if (n.length > 1 && letter(last)) {
          const re = new RegExp('(^|[^A-Za-zÀ-ɏ])' + _reEsc(n) + '\\s+' + _reEsc(last) + '\\.');
          if (re.test(text)) return n + ' ' + last + '.';
        }
      }
    }
    return '';
  }

  /* The student's classmates on the roster: opts.classmates, else the
     class's students other than this one. */
  function _classmates(
    f: CpFacts | null | undefined,
    student: CpStudent | null | undefined,
    opts: CpOpts,
  ): CpStudent[] {
    if (Array.isArray(opts.classmates)) return opts.classmates;
    const cid = f && f.cid;
    if (!cid) return [];
    const sid = student && student.id;
    return (commentSource().classmates(cid) as CpStudent[]).filter(function (s) {
      return s && s.id !== sid;
    });
  }

  /* The classmate a sentence names, or ''. */
  function _classmateIn(
    text: string,
    own: string[],
    f: CpFacts | null | undefined,
    student: CpStudent | null | undefined,
    opts: CpOpts,
  ): string {
    const others = (opts.others || []).filter(function (n) {
      return own.indexOf(n) < 0;
    });
    return _nameIn(text, others) || _initialIn(text, _classmates(f, student, opts), own);
  }

  /* ── The student's details as slots ────────────────────────────────── */

  // What each slot becomes for another student, on the chips.
  const SLOT_LABEL: Record<string, string> = {
    assignment: 'best piece',
    assignment2: 'lower-marked piece',
    seeWork: 'piece to show',
    aboutWork: 'piece to ask about',
    strengths: 'strongest competency',
    growthAreas: 'competency to grow',
    rise: 'competency that improved',
    fall: 'competency that slipped',
    focus: 'Focus Area',
    focusLow: 'Focus Area',
    nextSkill: 'next step',
    course: 'class name',
    standingWord: 'overall proficiency',
    missingCount: 'how many',
    absentCount: 'how many',
  };
  const ROLE_LABEL: Record<string, string> = {
    subj: 'he, she or they',
    obj: 'him, her or them',
    poss: 'his, her or their',
    refl: 'himself, herself or themselves',
  };
  const ROLE_SLOT: Record<string, string> = { subj: 'he', obj: 'him', poss: 'his', refl: 'himself' };
  // What each slot claims, for verify() (shared/comment-bank.js `claims`).
  const SLOT_CLAIMS: Record<string, string> = {
    assignment: 'bestPiece',
    assignment2: 'weakPiece',
    seeWork: 'focusWork',
    aboutWork: 'focusWork',
    strengths: 'strength',
    growthAreas: 'growthArea',
    focusLow: 'growthArea',
    rise: 'improved',
    fall: 'slipped',
    focus: 'nextStep',
    nextStep: 'nextStep',
    nextSkill: 'nextStep',
    standingWord: 'grade',
    missingCount: 'notHandedIn',
    absentCount: 'attendance',
  };
  const TITLE_SLOTS = ['assignment', 'assignment2', 'seeWork', 'aboutWork'];
  const COMP_SLOTS = ['strengths', 'growthAreas', 'focusLow', 'rise', 'fall', 'focus', 'nextSkill'];
  const NUMBER_WORDS = [
    'zero',
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
    'ten',
    'eleven',
    'twelve',
    'thirteen',
    'fourteen',
    'fifteen',
    'sixteen',
    'seventeen',
    'eighteen',
    'nineteen',
    'twenty',
  ];
  const COUNT_NOUNS: Record<string, string> = {
    missingCount: 'assignments?|pieces? of work|pieces?|tasks?|projects?',
    absentCount: 'class(?:es)?|days?',
  };

  // Words before the name that make it the subject ("and Gabriel explains").
  const SUBJ_BEFORE = [
    'and',
    'but',
    'so',
    'when',
    'because',
    'while',
    'that',
    'if',
    'as',
    'since',
    'where',
    'how',
    'why',
    'what',
    'until',
    'before',
    'after',
    'then',
    'although',
    'though',
    'once',
    'whether',
  ];
  // Words after "her" that make it him, not his ("ask her what", "her to").
  const OBJ_NEXT = [
    'what',
    'how',
    'why',
    'when',
    'where',
    'if',
    'that',
    'to',
    'and',
    'or',
    'but',
    'a',
    'an',
    'the',
    'about',
    'with',
    'for',
    'in',
    'on',
    'at',
    'by',
    'from',
    'this',
    'these',
    'those',
    'some',
    'more',
    'time',
    'which',
    'who',
    'whether',
    'again',
    'too',
    'also',
    'so',
    'as',
    'each',
    'every',
  ];
  // Verbs before "her" that take a person and a verb ("help her improve"),
  // and the verbs that follow there ("help her brother" stays his).
  const OBJ_BEFORE = [
    'help',
    'helps',
    'let',
    'lets',
    'make',
    'makes',
    'watch',
    'watches',
    'see',
    'sees',
    'hear',
    'hears',
  ];
  const BASE_VERBS = [
    'improve',
    'learn',
    'grow',
    'understand',
    'practise',
    'practice',
    'read',
    'write',
    'plan',
    'prepare',
    'choose',
    'finish',
    'start',
    'find',
    'see',
    'keep',
    'stay',
    'focus',
    'remember',
    'organize',
    'organise',
    'explain',
    'check',
    'think',
    'review',
    'study',
    'try',
    'use',
    'show',
    'take',
    'set',
    'share',
    'speak',
    'connect',
    'compare',
  ];
  const MODALS = ['can', 'could', 'will', 'would', 'should', 'may', 'might', 'must', 'shall'];
  const NOT_VERBS = [
    'and',
    'or',
    'but',
    'who',
    'which',
    'that',
    'to',
    'in',
    'on',
    'at',
    'with',
    'for',
    'of',
    'the',
    'a',
    'an',
    'his',
    'her',
    'their',
    'its',
    'too',
    'not',
    'as',
    'so',
  ];
  const ONE_TO_MANY: Record<string, string> = { is: 'are', was: 'were', has: 'have', does: 'do', goes: 'go' };
  const MANY_TO_ONE: Record<string, string> = { are: 'is', were: 'was', have: 'has', do: 'does', go: 'goes' };
  const PAST = [
    'made',
    'wrote',
    'took',
    'gave',
    'found',
    'brought',
    'built',
    'came',
    'went',
    'got',
    'kept',
    'held',
    'chose',
    'began',
    'led',
    'read',
    'saw',
    'thought',
    'taught',
    'knew',
    'drew',
    'spoke',
    'did',
    'had',
    'showed',
    'put',
    'set',
    'met',
    'won',
    'ran',
    'sat',
  ];

  /* The verb after a subject in the form for one person and for they:
     [explains|explain]. null when the word is not a verb that changes
     (a modal, the past, or not a verb at all). */
  function verbPair(word: string | null | undefined, they: boolean): [string, string] | null {
    const w = String(word || '');
    const lw = w.toLowerCase();
    if (!/^[a-z]+$/.test(lw) || NOT_VERBS.indexOf(lw) >= 0 || MODALS.indexOf(lw) >= 0) return null;
    if (/ed$/.test(lw) || PAST.indexOf(lw) >= 0) return null;
    if (!they) {
      if (ONE_TO_MANY[lw]) return [w, ONE_TO_MANY[lw]];
      if (!/[^s]s$/.test(lw) || lw.length < 3) return null;
      const many = /ies$/.test(lw)
        ? lw.slice(0, -3) + 'y'
        : /(ches|shes|sses|xes|zes|oes)$/.test(lw)
          ? lw.slice(0, -2)
          : lw.slice(0, -1);
      return [w, many];
    }
    if (MANY_TO_ONE[lw]) return [MANY_TO_ONE[lw], w];
    if (/s$/.test(lw)) return null;
    const one = /[^aeiou]y$/.test(lw) ? lw.slice(0, -1) + 'ies' : /(ch|sh|ss|x|z|o)$/.test(lw) ? lw + 'es' : lw + 's';
    return [one, w];
  }

  /* Verbs that may share a subject with the first one ("asks questions and
     shares ideas"): their plain forms. A word after "and", "or", "but" or a
     comma is made to agree only when it is one of these, so a list of
     nouns ("books and articles") is left alone. */
  const COORD_VERBS = BASE_VERBS.concat([
    'add',
    'answer',
    'apply',
    'ask',
    'attend',
    'bring',
    'build',
    'come',
    'complete',
    'contribute',
    'create',
    'describe',
    'design',
    'discuss',
    'draw',
    'edit',
    'encourage',
    'follow',
    'give',
    'help',
    'identify',
    'include',
    'join',
    'label',
    'lead',
    'listen',
    'look',
    'make',
    'manage',
    'measure',
    'meet',
    'observe',
    'offer',
    'participate',
    'predict',
    'present',
    'record',
    'reflect',
    'respond',
    'return',
    'revise',
    'solve',
    'submit',
    'support',
    'test',
    'turn',
    'work',
  ]);
  // Words that start a clause of its own: the scan for more verbs stops.
  const CLAUSE_WORDS =
    /\b(?:who|which|that|what|why|how|when|where|whether|because|while|if|until|before|after|since|although|though|once|unless)\b/i;
  /* The rest of a clause after its first verb, with each further verb of
     the same subject in both forms: "and shares" → "and [shares|share]".
     Stops at the end of the sentence, at the next subject or at a clause
     of its own. */
  function _moreVerbs(rest: string, they: boolean, subjects: { id: number }[] | undefined): string {
    let end = rest.search(/[.;:!?]/);
    if (end < 0) end = rest.length;
    (subjects || []).forEach(function (x) {
      const at = rest.indexOf('\u0001' + x.id + '\u0002');
      if (at >= 0 && at < end) end = at;
    });
    const sub = CLAUSE_WORDS.exec(rest.slice(0, end));
    if (sub) end = sub.index;
    const seg = rest
      .slice(0, end)
      .replace(
        /((?:,\s*|\s+)(?:(?:and|or|but)\s+)?)((?:(?:[a-z]+ly|also|then|always|often|still|sometimes)\s+)*)([A-Za-z]+)(?=\s+[A-Za-z\u0001“"])/g,
        function (m, lead, adv, w) {
          if (!/,|\b(?:and|or|but)\s+$/.test(lead)) return m;
          const pair = verbPair(w, they);
          if (!pair || COORD_VERBS.indexOf(pair[1].toLowerCase()) < 0) return m;
          return lead + adv + '[' + pair[0] + '|' + pair[1] + ']';
        },
      );
    return seg + rest.slice(end);
  }

  /* The student's details found in a sentence and swapped for slots.
     e: { names: the student's names, longest first; p: their pronouns
     { subj, obj, poss, refl } or null; values: { slot: value } from the
     context (titles, competencies, the next step, the proficiency word,
     counts, the class name) }. Returns { text, slots, chips, counts }:
     the template, the slots it uses, the chips ("Gabriel → student’s
     name") and, per count slot, 'one' or 'many'. */
  function slotify(text: string, e: CpEnt): CpSlotified {
    const marks: CpMark[] = [];
    const chips: CpChip[] = [];
    const counts: Record<string, string> = {};
    const chip = function (from: string, to: string) {
      if (
        !chips.some(function (c) {
          return c.from === from && c.to === to;
        })
      )
        chips.push({ from: from, to: to });
    };
    const mark = function (out: CpMark): string {
      marks.push(out);
      return '\u0001' + (marks.length - 1) + '\u0002';
    };
    let s = String(text);
    const v = e.values || {};
    const R = _R();

    // Assignment titles, as the realiser quotes them.
    TITLE_SLOTS.forEach(function (k) {
      if (!v[k]) return;
      const t = R.workTitle(v[k]).replace(/\.+$/, '');
      const full = String(v[k]).trim();
      [t, full].forEach(function (title) {
        if (!title) return;
        const re = new RegExp('[“"]' + _reEsc(title) + '(\\.?)[”"]', 'g');
        s = s.replace(re, function (m, dot) {
          chip('“' + t + '”', SLOT_LABEL[k]);
          return mark({ slot: k, text: '{' + k + '}' }) + dot;
        });
      });
      // A sentence typed for the bank (e.loose) may name the title without
      // quotes, with or without its lesson number; the realiser quotes the
      // slot.
      if (e.loose)
        [full, t].forEach(function (title) {
          if (!title || title.length < 4) return;
          const bare = new RegExp('(^|[^A-Za-zÀ-ɏ0-9“"])' + _reEsc(title) + '(?![A-Za-zÀ-ɏ0-9”"])', 'g');
          s = s.replace(bare, function (m, lead) {
            chip(title, SLOT_LABEL[k]);
            return lead + mark({ slot: k, text: '{' + k + '}' });
          });
        });
    });
    // The class name, the competencies, the next step and the proficiency
    // word, exactly as the context has them.
    ['course']
      .concat(COMP_SLOTS)
      .concat(['standingWord'])
      .forEach(function (k) {
        const val = String(v[k] || '').trim();
        if (val.length < 2) return;
        const re = new RegExp('(^|[^A-Za-zÀ-ɏ])' + _reEsc(val) + '(?![A-Za-zÀ-ɏ])', 'g');
        s = s.replace(re, function (m, lead) {
          chip(val, SLOT_LABEL[k]);
          return lead + mark({ slot: k, text: '{' + k + '}' });
        });
      });
    // The strongest competencies by their labels, as {strengths} too.
    Object.keys(e.labels || {}).forEach(function (k) {
      e.labels[k].forEach(function (val) {
        val = String(val || '').trim();
        if (val.length < 2) return;
        const re = new RegExp('(^|[^A-Za-zÀ-ɏ])' + _reEsc(val) + '(?![A-Za-zÀ-ɏ])', 'g');
        s = s.replace(re, function (m, lead) {
          chip(val, SLOT_LABEL[k]);
          return lead + mark({ slot: k, text: '{' + k + '}' });
        });
      });
    });
    // Counts: "One assignment", "three classes".
    Object.keys(COUNT_NOUNS).forEach(function (k) {
      const n = Math.floor(Number(v[k])) || 0;
      if (n <= 0) return;
      const re = new RegExp('(^|[^A-Za-zÀ-ɏ0-9])([A-Za-z]+|\\d+)(\\s+)(' + COUNT_NOUNS[k] + ')(?![A-Za-zÀ-ɏ])', 'g');
      s = s.replace(re, function (m, lead, num, sp, noun) {
        const said = /^\d+$/.test(num) ? Number(num) : NUMBER_WORDS.indexOf(num.toLowerCase());
        if (said !== n) return m;
        chip(num + ' ' + noun, SLOT_LABEL[k]);
        counts[k] = n === 1 ? 'one' : 'many';
        return lead + mark({ slot: k, text: '{' + k + '}' }) + sp + noun;
      });
    });

    // The student: the name, then the pronouns.
    const subjects: { id: number; they: boolean }[] = [];
    const role = function (at: number, possessive: boolean): string {
      if (possessive) return 'poss';
      const before = s
        .slice(0, at)
        .replace(/\u0001\d+\u0002/g, ' X ')
        .trim();
      if (!before || /[,;:]$/.test(before)) return 'subj';
      const prev = (before.match(/([A-Za-z’']+)$/) || ['', ''])[1].toLowerCase();
      return SUBJ_BEFORE.indexOf(prev) >= 0 ? 'subj' : 'obj';
    };
    const startsAt = function (str: string, at: number): boolean {
      return !/[A-Za-z0-9\u0001]/.test(str.slice(0, at));
    };
    (e.names || []).forEach(function (name) {
      if (!name || name.length < 2) return;
      const re = new RegExp('(^|[^A-Za-zÀ-ɏ])(' + _reEsc(name) + ")(’s|'s)?(?![A-Za-zÀ-ɏ])", 'g');
      s = s.replace(re, function (m, lead, nm, poss, at, str) {
        const r = role(at + lead.length, !!poss);
        const cap = startsAt(str, at + lead.length);
        const slot = ROLE_SLOT[r];
        chip(nm, 'student’s name');
        const mk = mark({
          slot: cap ? slot.charAt(0).toUpperCase() + slot.slice(1) : slot,
          text: null,
          role: r,
          cap: cap,
        });
        if (r === 'subj') subjects.push({ id: marks.length - 1, they: false });
        return lead + mk;
      });
    });
    const p = e.p as CpPronouns;
    if (p && p.subj) {
      const they = p.subj === 'they';
      const forms: { w: string; r: string }[] = [];
      (['subj', 'obj', 'poss', 'refl'] as Array<keyof CpPronouns>).forEach(function (r) {
        if (p[r] && !forms.some(f => f.w === p[r])) forms.push({ w: p[r], r: r });
      });
      // "her" is both him and his: decided by the words around it.
      const both = forms.filter(function (f) {
        return f.w === 'her';
      }).length
        ? 'her'
        : '';
      const words = forms
        .map(function (f) {
          return f.w;
        })
        .filter(function (w, i, xs) {
          return xs.indexOf(w) === i;
        })
        .sort(function (a, b) {
          return b.length - a.length;
        });
      if (words.length) {
        const re = new RegExp("(^|[^A-Za-zÀ-ɏ’'])(" + words.map(_reEsc).join('|') + ")(?![A-Za-zÀ-ɏ’'])", 'gi');
        s = s.replace(re, function (m, lead, w, at, str) {
          const lw = w.toLowerCase();
          let r;
          if (lw === both) {
            const after = str.slice(at + m.length);
            const next = (after.match(/^\s+([A-Za-z]+)/) || ['', ''])[1].toLowerCase();
            const prevWord = (str.slice(0, at + lead.length).match(/([A-Za-z]+)\s*$/) || ['', ''])[1].toLowerCase();
            r =
              !next ||
              /^\s*[.,;:!?)”]/.test(after) ||
              OBJ_NEXT.indexOf(next) >= 0 ||
              (OBJ_BEFORE.indexOf(prevWord) >= 0 && BASE_VERBS.indexOf(next) >= 0)
                ? 'obj'
                : 'poss';
          } else {
            r = (
              forms.find(function (f) {
                return f.w === lw;
              }) as { w: string; r: string }
            ).r;
          }
          const cap = startsAt(str, at + lead.length);
          const slot = ROLE_SLOT[r];
          chip(w, ROLE_LABEL[r]);
          const mk = mark({ slot: cap ? slot.charAt(0).toUpperCase() + slot.slice(1) : slot, text: null, role: r });
          if (r === 'subj') subjects.push({ id: marks.length - 1, they: they });
          return lead + mk;
        });
      }
    }
    // The verb after each subject agrees for one person and for they.
    subjects.forEach(function (sub) {
      const tag = '\u0001' + sub.id + '\u0002';
      const at = s.indexOf(tag);
      if (at < 0) return;
      const rest = s.slice(at + tag.length);
      const m = rest.match(
        /^(\s+)((?:(?:[a-z]+ly|always|often|also|still|now|never|sometimes|already|just|even)\s+)*)([A-Za-z]+)/,
      );
      if (!m) return;
      const pair = verbPair(m[3], sub.they);
      if (!pair) return;
      const verb = '[' + pair[0] + '|' + pair[1] + ']';
      const head = s.slice(0, at + tag.length) + m[1] + m[2] + verb;
      s = head + _moreVerbs(rest.slice(m[0].length), sub.they, subjects);
    });

    const slots: string[] = [];
    const out = s.replace(/\u0001(\d+)\u0002/g, function (m, i) {
      const x = marks[Number(i)];
      if (slots.indexOf(x.slot) < 0) slots.push(x.slot);
      return x.text || '{' + x.slot + '}';
    });
    return { text: out, slots: slots, chips: chips, counts: counts };
  }

  /* What is left in a template that only fits one student: a quotation,
     a capitalised word FullVision does not know, or a number. '' when
     nothing. */
  function _leftover(template: string): string {
    const t = String(template)
      .replace(/\{\w+\}/g, ' ')
      .replace(/\[[^\]]*\]/g, ' ');
    if (/[“”"]|‘[^’]+’/.test(t)) return 'a quotation';
    let first = true;
    const re = /[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ’'-]*/g;
    let m;
    const lead = String(template).replace(/^[\s“"(‘]+/, '');
    const starts = /^\{/.test(lead);
    while ((m = re.exec(t))) {
      const w = m[0];
      if (first && !starts) {
        first = false;
        continue;
      }
      first = false;
      if (/^[A-ZÀ-Þ]/.test(w) && !/^I(?:’[a-z]+|'[a-z]+)?$/.test(w)) return 'unknown word: ' + w;
    }
    if (/\d/.test(t)) return 'a number';
    return '';
  }

  /* The lint's finding in a few plain words. */
  function _lintReason(finding: string): string {
    if (/^idiom/.test(finding)) return 'an idiom';
    if (/^comparison/.test(finding)) return 'a comparison with classmates';
    return finding;
  }

  /* ── One sentence ──────────────────────────────────────────────────── */

  function _stepDef(step: string | null | undefined): CbStepDef | null {
    return (
      (window.CommentBank &&
        (CommentBank.DRAFT_STEPS as CbStepDef[]).find(function (x) {
          return x.key === step;
        })) ||
      null
    );
  }
  /* The steps a sentence of the teacher's own can stand in: not the grade,
     not a class line (support, closing, late work), not the IE comment's
     Required parts. */
  function stepAllowed(step: string | null | undefined): boolean {
    const def = _stepDef(step);
    return !!def && !def.line && !def.ie && def.key !== 'grade';
  }

  function _union(a: string[] | undefined, b: string[] | undefined): string[] {
    const out = (a || []).slice();
    (b || []).forEach(function (x) {
      if (out.indexOf(x) < 0) out.push(x);
    });
    return out;
  }

  /* The student's details the slots can take: their names, pronouns when
     on file (else the set the sentence uses, when it uses only one), and
     the context's values. */
  function entities(
    ctx: CbCtx | null | undefined,
    f: CpFacts | null | undefined,
    student: CpStudent | null | undefined,
    text: string,
  ): CpEnt {
    const names: string[] = [];
    const add = function (n: string | null | undefined) {
      n = String(n || '').trim();
      if (n && names.indexOf(n) < 0) names.push(n);
    };
    const st = student || {};
    const first = st.preferred || st.preferredName || st.firstName || (f && f.name) || '';
    if (first && st.lastName) add(first + ' ' + st.lastName);
    if (st.firstName && st.lastName) add(st.firstName + ' ' + st.lastName);
    add(f && f.name);
    add(st.preferred);
    add(st.preferredName);
    add(st.firstName);
    names.sort((a, b) => b.length - a.length);
    let p = null as CpPronouns | null;
    if (f && f.pronounsOnFile && f.pronouns) p = f.pronouns;
    else {
      const he = /\b(?:he|him|his|himself)\b/i.test(text || '');
      const she = /\b(?:she|her|hers|herself)\b/i.test(text || '');
      if (he && !she) p = { subj: 'he', obj: 'him', poss: 'his', refl: 'himself' };
      else if (she && !he) p = { subj: 'she', obj: 'her', poss: 'her', refl: 'herself' };
    }
    const values: Record<string, string> = {};
    TITLE_SLOTS.concat(COMP_SLOTS, ['course', 'standingWord', 'missingCount', 'absentCount']).forEach(function (k) {
      const v = ctx ? (ctx as Slots<CbCtx>)[k] : '';
      if (v) values[k] = SkillWords.isSkill(k) ? SkillWords.say(v, f && f.pronouns) : v;
    });
    // {strengths} fills with the strongest competencies' skills (the plan's
    // part 3), but the teacher may have named the competency itself; its
    // label is slotted the same way, from the facts behind the slot.
    const labels: Record<string, string[]> = { strengths: [] as string[] };
    ((ctx && ctx._facts && ctx._facts.strengths) || []).forEach(function (key) {
      const c = ((f && f.comps) || []).find(function (x) {
        return 'comp:' + x.id === key;
      });
      if (c && c.name) labels.strengths.push(String(c.name));
    });
    return { names: names, p: p, values: values, labels: labels };
  }

  /* One sentence of an approved comment, checked and made a template.
     row: its row on the Sentences card ({ step, s: the bank sentence it
     replaced, prov }); opts: { others: classmates' names, classmates: roster rows (default: the class's), family }.
     Returns { text, template: { text, slots, condition }, chips, offered }
     or { text, reason }. */
  function suggest(
    text: string | null | undefined,
    row: CpRow | null | undefined,
    ctx: CbCtx | null | undefined,
    f: CpFacts | null | undefined,
    student: CpStudent | null | undefined,
    opts: CpOpts | undefined,
  ): CpSuggestion {
    opts = opts || {};
    const R = _R();
    text = String(text || '').trim();
    const out = { text: text };
    const hit = _privateHit(text);
    if (hit) return Object.assign(out, { reason: 'private: ' + hit });
    const own = entities(ctx, f, student, text).names;
    const other = _classmateIn(text, own, f, student, opts);
    if (other) return Object.assign(out, { reason: 'another student: ' + other });
    if (_oneTime(text)) return Object.assign(out, { reason: 'about one day' });
    if (_date(text)) return Object.assign(out, { reason: 'a date' });
    const n = R.wordCount(text);
    if (n < MIN_WORDS) return Object.assign(out, { reason: 'under six words' });
    if (n > MAX_WORDS) return Object.assign(out, { reason: 'over 20 words' });
    const sl = slotify(text, entities(ctx, f, student, text));
    const left = _leftover(sl.text);
    if (left) return Object.assign(out, { reason: left });
    const lint = window.CommentLint ? CommentLint.findings(sl.text) : [];
    if (lint.length) return Object.assign(out, { reason: _lintReason(lint[0]) });

    const condition = _condition(sl, { row: row }, ctx, f, opts);
    const template = { text: sl.text, slots: sl.slots, condition: condition };
    return Object.assign(out, {
      template: template,
      chips: sl.chips,
      offered: offeredWhen(condition),
    });
  }

  /* The condition a template is bound to. bind: { row } for a sentence
     that sat in a row of the Sentences card (its step, the bank sentence
     it replaced with its `when`, `needs` and claims, the competencies that
     sentence was about); or { step, when, needs, claims, group } for a
     sentence the teacher wrote for a part and, when they chose one, a
     case. A part with no case is `general`: it claims nothing, so
     Generate picks it only when nothing more specific fits. Always the
     kind of class. */
  function _condition(
    sl: CpSlotified,
    bind: CpBind,
    ctx: CbCtx | null | undefined,
    f: CpFacts | null | undefined,
    opts: CpOpts | undefined,
  ): CpCondition {
    opts = opts || {};
    const row = bind.row || null;
    const def = _stepDef(row ? row.step : bind.step) as Required<CbStepDef>;
    const base = row ? row.s || null : null;
    const dataSlots = sl.slots.filter(function (k) {
      return !/^(he|He|him|his|His|himself)$/.test(k);
    });
    const comps: Record<string, string[]> = {};
    if (row) {
      const was = (row.prov && row.prov.values) || {};
      const baseSlots = Object.keys(was).filter(function (k) {
        return !/^when\./.test(k);
      });
      COMP_SLOTS.forEach(function (k) {
        if (baseSlots.indexOf(k) < 0 || dataSlots.indexOf(k) >= 0) return;
        const names = ((ctx && ctx._compNames) || {})[k] || [];
        if (names.length) comps[k] = names.slice();
      });
    }
    const caseNeeds = row ? (base ? base.needs : []) : bind.needs || [];
    let needs = _union(caseNeeds, dataSlots);
    needs = _union(needs, Object.keys(comps));
    let claims = (row ? base && base.claims : bind.claims) || [];
    dataSlots.concat(Object.keys(comps)).forEach(function (k) {
      if (SLOT_CLAIMS[k]) claims = _union(claims, [SLOT_CLAIMS[k]]);
    });
    const when = Object.assign({}, (row ? base && base.when : bind.when) || {});
    const condition: CpCondition = {
      step: def.key,
      part: def.part,
      group: (row ? base && base.group : bind.group) || def.groups[0],
      family: opts.family || (f && f.family) || '',
      when: when,
      needs: needs,
      claims: claims,
    };
    if (Object.keys(comps).length) condition.comps = comps;
    if (Object.keys(sl.counts).length) condition.counts = sl.counts;
    if (!row && !Object.keys(when).length && !(bind.needs || []).length) condition.general = true;
    return condition;
  }

  /* ── A sentence the teacher writes for the bank (Colin, Nov 1) ────────
     "+ Write Your Own" and "Add to My Bank" on the Term Questionnaire: one
     line, written for the student on screen, slotted the same way as a
     suggestion and bound to a row's case or to a part (and a case the
     teacher picked). The teacher's text is theirs: the lint, the 6–20-word
     rule, a date, a one-day marker, a quotation, a number and an unknown
     capitalised word are advice under the box, each in plain words; only
     a health or designation word and another student's name block the
     save, since the sentence would be used for other students. */

  // A plain one-word verb for a few phrasal verbs the lint flags.
  const TRY: Record<string, string> = {
    'keep up': 'continue',
    'find out': 'learn',
    'figure out': 'solve',
    'work out': 'solve',
    'give up': 'stop',
    'point out': 'show',
    'carry out': 'do',
    'set up': 'prepare',
    'hand in': 'submit',
    'build on': 'extend',
    'back up': 'support',
  };
  function _q(w: string): string {
    return '“' + w + '”';
  }
  function _reOf(str: unknown): RegExp | null {
    const m = /^\/([\s\S]*)\/([a-z]*)$/.exec(String(str || ''));
    try {
      return m ? new RegExp(m[1], m[2]) : null;
    } catch (e) {
      return null;
    }
  }
  function _matchOf(reStr: unknown, text: string): string {
    const re = _reOf(reStr);
    const m = re && String(text).match(re);
    return m ? m[0].trim() : '';
  }
  /* One lint finding as advice. */
  function _adviceFor(finding: string, text: string): string {
    const m = /^([a-z ]+): ([\s\S]*)$/.exec(finding);
    const kind = m ? m[1] : finding;
    const what = m ? m[2] : '';
    switch (kind) {
      case 'phrasal verb':
        return (
          _q(what) +
          ' is a phrase families may not know; try ' +
          (TRY[what] ? _q(TRY[what]) : 'a plain one-word verb') +
          '.'
        );
      case 'idiom': {
        const hit = _matchOf(what, text);
        return (hit ? _q(hit) + ' is a saying' : 'This has a saying') + ' families may not know; try plain words.';
      }
      case 'person praise':
        return _q(what) + ' praises the person; say what the work or the habit showed instead.';
      case 'comparison': {
        const c = _matchOf(what, text);
        return (c ? _q(c) + ' compares' : 'This compares') + ' with classmates; a report describes only this student.';
      }
      case 'evaluative word':
        return _q(what) + ' is a judging word the bank leaves out; say what the student did instead.';
      default:
        return finding;
    }
  }
  function _leftoverAdvice(left: string): string {
    if (left === 'a quotation') return 'A quotation fits this student only; leave it out of a bank sentence.';
    if (left === 'a number') return 'A number fits this student only, so every student’s comment would say it.';
    const w = left.replace(/^unknown word: /, '');
    return _q(w) + ' is a name FullVision cannot turn into a slot, so every student’s comment would say it.';
  }

  /* A template in plain words for the preview under the box ("Saved as:
     [Name] uses feedback on one piece before the final version."): a
     name or pronoun slot in brackets, a data slot by its label, a verb in
     its one-person form. No slot syntax is shown. */
  const PLAIN: Record<string, string> = {
    He: '[Name]',
    His: '[Name]’s',
    he: '[he/she/they]',
    him: '[him/her/them]',
    his: '[his/her/their]',
    himself: '[himself/herself/themselves]',
    name: '[Name]',
  };
  function plainWords(template: string | null | undefined): string {
    return String(template || '')
      .replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$1')
      .replace(/\{(\w+)\}/g, function (m, k) {
        return PLAIN[k] || '[' + (SLOT_LABEL[k] || k) + ']';
      });
  }

  /* One sentence the teacher wrote, as a template with advice. bind: see
     _condition. opts: { others: classmates' names, classmates: roster rows (default: the class's), family }. Returns
     { text, template, chips, preview, offered, advice: [plain sentences],
       blocked: '' or why it cannot be saved }; no template for an empty
     line. */
  function compose(
    text: string | null | undefined,
    bind: CpBind | null | undefined,
    ctx: CbCtx | null | undefined,
    f: CpFacts | null | undefined,
    student: CpStudent | null | undefined,
    opts: CpOpts | undefined,
  ): CpCompose {
    opts = opts || {};
    const R = _R();
    text = String(text || '')
      .replace(/\s+/g, ' ')
      .trim();
    const out = {
      text: text,
      template: null as CpTemplate | null,
      chips: [] as CpChip[],
      preview: '',
      offered: '',
      advice: [] as string[],
      blocked: '',
    };
    if (!text) return out;
    const hit = _privateHit(text);
    if (hit) out.blocked = _q(hit) + ' is a health or designation word; a bank sentence cannot hold one.';
    const e = entities(ctx, f, student, text);
    const other = _classmateIn(text, e.names, f, student, opts);
    if (!out.blocked && other)
      out.blocked = _q(other) + ' is a classmate’s name; a bank sentence cannot name another student.';
    const oneDay = _oneTime(text);
    const date = _date(text);
    if (oneDay) out.advice.push('This is about one day; a bank sentence is used every term.');
    if (date) out.advice.push('A date fits one report only; a bank sentence is used every term.');
    e.loose = true;
    const sl = slotify(text, e);
    const left = _leftover(sl.text);
    // A weekday or month is already the one-day or date advice.
    if (left && !((oneDay || date) && /^unknown word/.test(left))) out.advice.push(_leftoverAdvice(left));
    ((window.CommentLint ? CommentLint.findings(sl.text) : []) as string[]).forEach(function (fd) {
      if (/^over 20 words/.test(fd)) return;
      out.advice.push(_adviceFor(fd, text));
    });
    const condition = _condition(sl, bind || {}, ctx, f, opts);
    condition.own = true;
    out.template = { text: sl.text, slots: sl.slots, condition: condition };
    out.chips = sl.chips;
    out.preview = plainWords(sl.text);
    out.offered = offeredWhen(condition);
    return out;
  }

  /* An approved comment's sentences that the teacher wrote or changed,
     each checked (suggest()). rows: the Sentences card's rows. */
  function fromRows(
    rows: CpRow[] | null | undefined,
    ctx: CbCtx | null | undefined,
    f: CpFacts | null | undefined,
    student: CpStudent | null | undefined,
    opts: CpOpts | undefined,
  ): CpSuggestion[] {
    const out: CpSuggestion[] = [];
    (rows || []).forEach(function (row) {
      if (!row || !row.edited || row.classLine || !stepAllowed(row.step)) return;
      const parts = [row.text] as string[];
      parts.forEach(function (t) {
        out.push(suggest(t, row, ctx, f, student, opts));
      });
    });
    return out;
  }

  /* ── "Offered when …" ──────────────────────────────────────────────── */

  const FAMILY_LABEL: Record<string, string> = {
    adst: 'ADST',
    arts: 'Arts',
    career: 'Career Education',
    ela: 'English',
    languages: 'Languages',
    math: 'Math',
    pe: 'PE',
    science: 'Science',
    socials: 'Socials',
  };
  const COMP_SAYS: Record<string, string[]> = {
    strengths: ['is a strength'],
    growthAreas: ['is an area to grow'],
    focusLow: ['is an area to grow'],
    rise: ['improved'],
    fall: ['slipped'],
    focus: ['the next step is'],
    nextSkill: ['the next step is'],
  };
  function _or(xs: string[] | undefined): string {
    xs = xs || [];
    return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' or ' + xs[xs.length - 1];
  }
  function _habitName(k: string): string {
    const h = window.CommentBank && CommentBank.HABITS.find(x => x.key === k);
    return h ? h.name : k;
  }
  /* When a template is offered, in plain words: "Offered when Evidence is
     a strength, in Socials classes". */
  function offeredWhen(c: Partial<CpCondition> | null | undefined): string {
    c = c || {};
    const bits: string[] = [];
    const comps = c.comps || {};
    Object.keys(comps).forEach(function (k) {
      const says = (COMP_SAYS[k] || ['is a competency'])[0];
      const who = _or(comps[k]);
      bits.push(/^the /.test(says) ? says + ' ' + who : who + ' ' + says);
    });
    const counts = c.counts || {};
    const needs = c.needs || [];
    if (counts.missingCount === 'one') bits.push('one assignment is not handed in');
    else if (counts.missingCount === 'many') bits.push('two or more assignments are not handed in');
    else if (needs.indexOf('missingWork') >= 0) bits.push('work is not handed in');
    if (counts.absentCount === 'one') bits.push('one class was missed');
    else if (counts.absentCount === 'many') bits.push('two or more classes were missed');
    if (needs.indexOf('habitsExcellent') >= 0) bits.push('every habit is rated Consistently');
    if (needs.indexOf('habitsGood') >= 0) bits.push('every habit is rated Usually or Consistently');
    if (needs.indexOf('habitToBuild') >= 0) bits.push('one habit is rated Sometimes or Rarely');
    if (needs.indexOf('habitsToBuild') >= 0) bits.push('two habits are rated Sometimes or Rarely');
    const when = c.when || {};
    const scale = (window.CommentBank && CommentBank.SCALE) || [];
    Object.keys(when).forEach(function (k) {
      if (k === 'picture') bits.push('the term’s picture is ' + when[k]);
      else if (k === 'standing') bits.push('overall is ' + when[k]);
      else if (['grade', 'path', 'ieProblem'].indexOf(k) < 0 && scale[(when[k] as number) - 1])
        bits.push(_habitName(k) + ' is rated ' + scale[(when[k] as number) - 1]);
    });
    const fam = FAMILY_LABEL[c.family as string] || '';
    const list = _R().list(bits);
    if (list) return 'Offered when ' + list + (fam ? ', in ' + fam + ' classes' : '');
    // A part with no case: Generate puts it in a draft whenever nothing
    // more specific fits, so the preview says so (Nov 3 sweep).
    if (c.general)
      return (
        'Generate uses it for any student' + (fam ? ' in ' + fam + ' classes' : '') + ' when nothing more specific fits'
      );
    return fam ? 'Offered in ' + fam + ' classes' : 'Offered for every student';
  }

  /* ── Near-duplicates ───────────────────────────────────────────────── */

  function _wordSet(text: string): Record<string, boolean> {
    const ws = (window.CommentLint ? CommentLint.words(text) : String(text).toLowerCase().split(/\W+/)) as string[];
    const out: Record<string, boolean> = {};
    ws.forEach(function (w) {
      if (w) out[w] = true;
    });
    return out;
  }
  /* Two templates are near-duplicates when most of their words are the same
     (a slot counts as one word): shared words over the longer one's, 0.8 or
     more. */
  function near(a: string, b: string): boolean {
    const x = _wordSet(a);
    const y = _wordSet(b);
    const kx = Object.keys(x);
    const ky = Object.keys(y);
    if (!kx.length || !ky.length) return false;
    const both = kx.filter(function (w) {
      return y[w];
    }).length;
    return both / Math.max(kx.length, ky.length) >= NEAR;
  }

  /* ── The bank: device copy, server, COMMENT_BANK ───────────────────── */

  const list = (): CpKept[] => commentSource().ownSentences();

  /* A kept template as a bank sentence, or null when it no longer reads
     as one (no step, or the lint flags it). A sentence the teacher wrote
     for the bank themselves (`own`) is theirs: the lint was advice when
     they saved it, so it stays. One bound to a part with no case is
     `general`. */
  function toSentence(row: CpKept | null | undefined): CbSentence | null {
    if (!row || !row.text) return null;
    const c = row.condition || {};
    const s: CbSentence = {
      id: 'mine:' + row.id,
      part: c.part,
      group: c.group as string,
      text: String(row.text),
      needs: (c.needs || []).slice(),
      when: Object.assign({}, c.when || {}),
      claims: (c.claims || []).slice(),
      mine: true,
      src: 'yours',
    };
    // Always the kind of class: one written in a class FullVision has no
    // kind for stays in such classes, and never reaches a Socials or
    // Science class (Nov 3 sweep: a lab sentence in a Social Studies 11
    // draft).
    s.subjects = [c.family || ''];
    if (c.comps && Object.keys(c.comps).length) s.comps = c.comps;
    if (c.counts && Object.keys(c.counts).length) s.counts = c.counts;
    if (c.general) s.general = true;
    if (!window.CommentBank || !CommentBank.stepOf(s) || !stepAllowed(CommentBank.stepOf(s))) return null;
    if (!c.own && window.CommentLint && CommentLint.findings(s.text).length) return null;
    return s;
  }
  function sentences() {
    return list().map(toSentence).filter(Boolean) as NonNullable<ReturnType<typeof toSentence>>[];
  }
  function count() {
    return sentences().length;
  }

  /* The kept sentences in COMMENT_BANK, marked `mine`, in place of any put
     there before. */
  function install(bank?: ({ sentences: CbSentence[] } | null) | undefined): void {
    bank = bank || (typeof COMMENT_BANK !== 'undefined' ? COMMENT_BANK : null);
    if (!bank || !Array.isArray(bank.sentences)) return;
    for (let i = bank.sentences.length - 1; i >= 0; i--) if (bank.sentences[i].mine) bank.sentences.splice(i, 1);
    sentences().forEach(function (s) {
      bank.sentences.push(s);
    });
  }

  /* Keep a template: in the bank now, and to the server through the
     outbox. The same text replaces the earlier one's condition, as the
     server does. Returns the entry. */
  /* A sentence's bank id after its save landed: the server's id in place
     of the one it was kept under, so a row drawn before then (Browse
     Sentences' Use) still finds it (Nov 3 sweep). */
  const _alias: Record<string, string> = {};
  function currentId(id: string): string {
    const seen: Record<string, boolean> = {};
    while (_alias[id] && !seen[id]) {
      seen[id] = true;
      id = _alias[id];
    }
    return id;
  }

  /* ── Suggestions per class and report ──────────────────────────────── */

  function _state(cid: string, termId: string): CpState {
    return commentSource().sheetState(cid, termId);
  }

  function hasNote(cid: string, termId: string, sid: string | number): boolean {
    return !!_state(cid, termId).by[String(sid)];
  }

  /* What the sheet shows: the suggestions not yet kept or skipped, in
     roster order (order: student ids), each near-duplicate of the shared
     bank, the teacher's bank or an earlier suggestion left out; and every
     sentence left out, with why. */
  function review(cid: string, termId: string, order: Array<string | number> | undefined): CpReview {
    const st = _state(cid, termId);
    const sids = (order || []).map(String).filter(function (sid) {
      return !!st.by[sid];
    });
    Object.keys(st.by).forEach(function (sid) {
      if (sids.indexOf(sid) < 0) sids.push(sid);
    });
    const shared = (typeof COMMENT_BANK !== 'undefined' ? COMMENT_BANK.sentences : []).filter(function (s) {
      return !s.mine;
    });
    const mine = sentences();
    const pending: CpPending[] = [];
    const left: { text: string; reason: string }[] = [];
    sids.forEach(function (sid) {
      const by = st.by[sid];
      (by.items || []).forEach(function (it, i) {
        const key = sid + ':' + i;
        if (!it.template) {
          left.push({ text: it.text, reason: it.reason as string });
          return;
        }
        if (st.decided[key]) return;
        const t = it.template.text;
        if (
          shared.some(function (s) {
            return near(s.text, t);
          })
        ) {
          left.push({ text: it.text, reason: 'already in the bank' });
          return;
        }
        if (
          mine.some(function (s) {
            return near(s.text, t);
          })
        ) {
          left.push({ text: it.text, reason: 'already in your bank' });
          return;
        }
        if (
          pending.some(function (x) {
            return near(x.template.text, t);
          })
        )
          return;
        pending.push(Object.assign({ key: key, sid: sid, name: by.name }, it) as CpPending);
      });
    });
    return { pending: pending, left: left, done: !!st.done, status: st.status || '' };
  }

  /* ── The sheet ─────────────────────────────────────────────────────── */

  const _shownNow: Record<string, boolean> = {};

  /* Whether the sheet should open now for a class's report. after: the
     class's last comment was just approved (it opens unless the teacher
     chose Done); otherwise only when the teacher chose Later before, once
     a page. */
  function shouldOffer(cid: string, termId: string, after: boolean | undefined): boolean {
    const st = _state(cid, termId);
    if (st.done) return false;
    if (after) return true;
    return st.status === 'later' && !_shownNow[cid + '|' + termId];
  }

  return {
    stepAllowed: stepAllowed,
    slotify: slotify,
    entities: entities,
    compose: compose,
    fromRows: fromRows,
    currentId: currentId,
    count: count,
    install: install,
    hasNote: hasNote,
    review: review,
    shouldOffer: shouldOffer,
  };
})();

window.PersonalBank = PersonalBank; // bridge until the classic files that read it import it
