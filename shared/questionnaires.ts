// @ts-check
/* Student questionnaires: a class's forms, from the server or, in Demo
   Mode, this device (docs/STUDENT-VOICE-PLAN.md, PR 5).

   A signed-in class reads and writes the questionnaire tables through the
   v2 wrappers (migrations/20261025_questionnaires_tables_and_functions.sql).
   Demo Mode keeps the same shapes in localStorage under
   gb-questionnaires-<cid>, so the Reflect tab works there too; a
   signed-in class never falls back to a device copy, so no local id ever
   reaches the database. The templates come from the server, or from
   shared/questionnaire-templates.js when it can't be read. */
export type QuestionnaireInput = {
  id?: string | null;
  kind?: string | null;
  title?: string;
  template_id?: string | null;
  theme?: string | null;
  report_period?: number | null;
  parent_id?: string | null;
  opens_on?: string | null;
  closes_on?: string | null;
  is_on?: boolean;
  myed_comment?: string | null;
  questions?: RfQuestion[] | null;
};

export type QuestionnaireTemplate = {
  id: string;
  kind?: string;
  title?: string;
  theme?: string | null;
  myed_comment?: string | null;
  questions: RfQuestion[];
};
/** What a window.v2 questionnaire call settles with (shared/data-rpc-wrappers.ts); the calls may be missing. */
type QuestionnaireReply<T> = Promise<
  { data?: T | null; error?: { code?: unknown; message?: unknown } | null } | undefined
>;
export interface QuestionnaireCalls {
  listQuestionnaireTemplates?(): QuestionnaireReply<QuestionnaireTemplate[]>;
  listCourseQuestionnaires?(cid: string): QuestionnaireReply<RfQuestionnaire[]>;
  listCourseResponses?(cid: string): QuestionnaireReply<import('../types/strict/L1-09').SvResponsesByQ>;
  upsertQuestionnaire?(params: Record<string, unknown>): QuestionnaireReply<RfQuestionnaire>;
  setQuestionnaireOn?(id: string, on: unknown): QuestionnaireReply<unknown>;
  deleteQuestionnaire?(id: string): QuestionnaireReply<unknown>;
}
export var Questionnaires = (function () {
  'use strict';

  var _byCourse: Record<string, RfQuestionnaire[]> = {}; // cid -> [questionnaire]
  var _loading: Partial<Record<string, Promise<RfQuestionnaire[]>>> = {}; // cid -> Promise
  var _at: Record<string, number> = {}; // cid -> when the server copy was last read
  var _templates: QuestionnaireTemplate[] | null = null;

  function _localKey(cid: string) {
    return 'gb-questionnaires-' + cid;
  }

  function _readLocal(cid: string): RfQuestionnaire[] {
    try {
      var raw = localStorage.getItem(_localKey(cid));
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function _writeLocal(cid: string, list: RfQuestionnaire[]) {
    try {
      localStorage.setItem(_localKey(cid), JSON.stringify(list));
    } catch (e) {
      /* a full device keeps the copy in memory for this visit */
    }
  }

  function _localId(prefix: string) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function templates(): QuestionnaireTemplate[] {
    return _templates || (typeof QUESTIONNAIRE_TEMPLATES !== 'undefined' ? QUESTIONNAIRE_TEMPLATES : []);
  }

  function template(id: string | null | undefined): QuestionnaireTemplate | null {
    return (
      templates().find(function (t) {
        return t.id === id;
      }) || null
    );
  }

  /* The reflection template for a grade and reporting period (1 November,
     2 March, 3 June). */
  function reflectionTemplate(grade: number | string, period: number | string) {
    return template('core-' + grade + '-' + period);
  }

  /* The class's grade as a number 8–12, or null for a range or none. */
  function courseGrade(course: { gradeLevel?: string | number | null } | null | undefined) {
    var m = /^\s*(\d{1,2})\s*$/.exec(String((course && course.gradeLevel) || ''));
    var g = m ? Number(m[1]) : null;
    return (g as number) >= 8 && (g as number) <= 12 ? g : null;
  }

  /* The reporting period a date falls in: September–December November's,
     January–March March's, April onward June's. */
  function periodFor(date: Date) {
    var m = (date || new Date()).getMonth() + 1;
    if (m >= 9) return 1;
    if (m <= 3) return 2;
    return 3;
  }

  function list(cid: string): RfQuestionnaire[] {
    return _byCourse[cid] || [];
  }

  function loaded(cid: string) {
    return Object.prototype.hasOwnProperty.call(_byCourse, cid);
  }

  /* Reads the class's questionnaires (and the templates, once). Resolves
     with the list; calls onChange when anything new arrived. */
  function load(cid: string, onChange?: (cid: string) => void): Promise<RfQuestionnaire[]> {
    if (!cid) return Promise.resolve([]);
    if (_demo()) {
      _byCourse[cid] = _readLocal(cid);
      return Promise.resolve(_byCourse[cid]);
    }
    if (_loading[cid]) return _loading[cid];
    var v2 = (window.v2 || {}) as QuestionnaireCalls;
    var tpl =
      _templates || !v2.listQuestionnaireTemplates
        ? Promise.resolve(null)
        : v2.listQuestionnaireTemplates().then(function (res) {
            if (res && res.data && res.data.length) _templates = res.data;
          });
    var mine = v2.listCourseQuestionnaires
      ? v2.listCourseQuestionnaires(cid).then(function (res) {
          if (res && res.data) _byCourse[cid] = res.data;
        })
      : Promise.resolve();
    _loading[cid] = Promise.all([tpl, mine]).then(function () {
      delete _loading[cid];
      _at[cid] = Date.now();
      if (!loaded(cid)) _byCourse[cid] = [];
      if (onChange) onChange(cid);
      return _byCourse[cid];
    });
    return _loading[cid];
  }

  /* How long ago the class's copy was read from the server (Infinity
     before the first read). Demo Mode reads this device every time. */
  function age(cid: string) {
    if (_demo()) return 0;
    return _at[cid] ? Date.now() - _at[cid] : Infinity;
  }

  /* Reads the class again when the copy is older than `ms`, so answers sent
     since show when a teacher opens the page again; onChange after. */
  function refreshIfStale(cid: string, ms: number, onChange: (cid: string) => void) {
    if (!cid || _demo() || _loading[cid] || !loaded(cid) || age(cid) < ms) return false;
    load(cid, onChange);
    return true;
  }

  function find(cid: string, pred: (q: RfQuestionnaire) => boolean) {
    return list(cid).find(pred) || null;
  }

  function _replace(cid: string, q: RfQuestionnaire) {
    var all = list(cid).filter(function (x) {
      return x.id !== q.id;
    });
    all.push(q);
    _byCourse[cid] = all;
    if (_demo()) _writeLocal(cid, all);
    return q;
  }

  function _questionsFrom(tpl: QuestionnaireTemplate | null) {
    return ((tpl && tpl.questions) || []).map(function (q, i) {
      return Object.assign(
        {
          id: _localId('qq'),
          display_order: i + 1,
          options: {},
          core_ids: [],
          repeated_key: null,
          teacher_only: false,
          prompt_translations: {},
        },
        JSON.parse(JSON.stringify(q)),
      );
    });
  }

  /* Saves a whole questionnaire: { id?, kind, title, template_id, theme,
     report_period, parent_id, opens_on, closes_on, is_on, myed_comment,
     questions }. questions null on a new one copies its template's. */
  function save(cid: string, q: QuestionnaireInput): Promise<RfQuestionnaire | null> {
    if (_demo()) {
      var tpl = q.template_id ? template(q.template_id) : null;
      var now = new Date().toISOString();
      var prev = q.id ? find(cid, x => x.id === q.id) : null;
      var saved = Object.assign({}, prev || {}, q, {
        id: q.id || _localId('q'),
        course_id: cid,
        theme: q.theme != null ? q.theme : tpl ? tpl.theme : null,
        myed_comment: q.myed_comment != null ? q.myed_comment : tpl ? tpl.myed_comment : null,
        questions: Array.isArray(q.questions)
          ? q.questions.map(function (x, i) {
              return Object.assign({ id: _localId('qq') }, x, { display_order: i + 1 });
            })
          : prev
            ? prev.questions
            : _questionsFrom(tpl),
        answered: (prev && prev.answered) || [],
        updated_at: now,
        created_at: (prev && prev.created_at) || now,
      });
      return Promise.resolve(_replace(cid, saved as RfQuestionnaire));
    }
    var v2 = (window.v2 || {}) as QuestionnaireCalls;
    if (!v2.upsertQuestionnaire) return Promise.resolve(null);
    var serverQs = Array.isArray(q.questions)
      ? q.questions.map(function (x) {
          var out: RfQuestion = {
            prompt: x.prompt,
            kind: x.kind,
            options: x.options || {},
            core_ids: x.core_ids || [],
            repeated_key: x.repeated_key || null,
            teacher_only: !!x.teacher_only,
            prompt_translations: x.prompt_translations || {},
          };
          if (/^[0-9a-f-]{36}$/i.test(x.id || '')) out.id = x.id;
          return out;
        })
      : null;
    return v2
      .upsertQuestionnaire({
        id: q.id,
        courseId: cid,
        kind: q.kind,
        title: q.title,
        templateId: q.template_id,
        theme: q.theme,
        reportPeriod: q.report_period,
        parentId: q.parent_id,
        opensOn: q.opens_on,
        closesOn: q.closes_on,
        isOn: q.is_on !== false,
        myedComment: q.myed_comment,
        questions: serverQs,
      })
      .then(function (res) {
        var row = res && res.data;
        if (!row || !row.id) return null;
        var prev = find(cid, x => x.id === row!.id);
        row.answered = (prev && prev.answered) || [];
        return _replace(cid, row);
      });
  }

  /* A teacher-built reflection (docs/plans/reflect-plan.md, "The data
     contract"): kind custom, no template, report period or parent; its
     description is the theme. spec: { id?, title, theme, opens_on,
     closes_on, is_on, questions }. */
  function saveCustom(cid: string, spec: QuestionnaireInput) {
    return save(cid, {
      id: spec.id || null,
      kind: 'custom',
      title: spec.title,
      template_id: null,
      theme: spec.theme || null,
      report_period: null,
      parent_id: null,
      opens_on: spec.opens_on || null,
      closes_on: spec.closes_on || null,
      is_on: !!spec.is_on,
      myed_comment: null,
      questions: spec.questions || [],
    });
  }

  function _todayIso() {
    var d = new Date();
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  }

  /* Turns a questionnaire on, creating it from its template the first time.
     The switch is the gate (reflect plan, "What changes" 2): nothing sets a
     closing date, and turning on one that is past its closing date (or not
     open yet) opens it today with no closing date. */
  function turnOn(cid: string, spec: QuestionnaireInput, today?: string): Promise<RfQuestionnaire | null> {
    var d = today || _todayIso();
    var existing = spec.id ? find(cid, x => x.id === spec.id) : null;
    if (existing) {
      var closed = existing.closes_on && existing.closes_on < d;
      var later = existing.opens_on && existing.opens_on > d;
      if (!closed && !later) return setOn(cid, existing.id, true);
      return save(
        cid,
        Object.assign({}, existing, {
          questions: (existing.questions || []).filter(function (x) {
            return !x.archived;
          }),
          is_on: true,
          opens_on: later ? d : existing.opens_on,
          closes_on: closed ? null : existing.closes_on,
        }),
      );
    }
    var tpl = template(spec.template_id);
    return save(cid, {
      kind: spec.kind || (tpl && tpl.kind),
      title: spec.title || (tpl && tpl.title) || 'Reflection',
      template_id: spec.template_id,
      report_period: spec.report_period || null,
      parent_id: spec.parent_id || null,
      opens_on: spec.opens_on || d,
      closes_on: spec.closes_on || null,
      is_on: true,
      questions: null,
    });
  }

  function setOn(cid: string, id: string | null | undefined, on: boolean): Promise<RfQuestionnaire | null> {
    var q = find(cid, x => x.id === id);
    if (!q) return Promise.resolve(null);
    q.is_on = !!on;
    if (_demo()) return Promise.resolve(_replace(cid, q));
    var v2 = (window.v2 || {}) as QuestionnaireCalls;
    return (v2.setQuestionnaireOn ? v2.setQuestionnaireOn(id!, on) : Promise.resolve()).then(function () {
      return q;
    });
  }

  /* Deletes a questionnaire nobody has answered (delete_questionnaire
     refuses once anyone has, error 23503: it would delete their answers).
     Resolves { deleted } or { refused } (someone has answered) or { error };
     only a delete the server took leaves the list. Demo Mode follows the
     same rule. */
  function remove(cid: string, id: string): Promise<{ deleted?: boolean; refused?: boolean; error?: string }> {
    var q = find(cid, x => x.id === id);
    if (!q) return Promise.resolve({ error: 'missing' });
    var drop = function () {
      _byCourse[cid] = list(cid).filter(function (x) {
        return x.id !== id && x.parent_id !== id;
      });
      if (_demo()) _writeLocal(cid, _byCourse[cid]);
      return { deleted: true };
    };
    if ((q.answered || []).length) return Promise.resolve({ refused: true });
    if (_demo()) return Promise.resolve(drop());
    var v2 = (window.v2 || {}) as QuestionnaireCalls;
    if (!v2.deleteQuestionnaire) return Promise.resolve({ error: 'unavailable' });
    return v2.deleteQuestionnaire(id).then(function (res) {
      var err = res && res.error;
      if (!err) return drop();
      if (String(err.code) === '23503' || /answer/i.test(String(err.message || ''))) return { refused: true };
      return { error: err as string & typeof err }; // bug?: the server's error object goes where the type says a string; nothing reads it
    });
  }

  /* Copies a questionnaire into another class: the same title, description
     and questions (no question ids), saved there Off. */
  function copyTo(fromCid: string, id: string, toCid: string) {
    var src = find(fromCid, x => x.id === id);
    if (!src || !toCid || toCid === fromCid) return Promise.resolve(null);
    var wasLoaded = loaded(toCid);
    if (_demo()) _byCourse[toCid] = _readLocal(toCid);
    var questions = (src.questions || [])
      .filter(function (x) {
        return !x.archived;
      })
      .map(function (x) {
        return {
          prompt: x.prompt,
          kind: x.kind,
          options: JSON.parse(JSON.stringify(x.options || {})),
          core_ids: (x.core_ids || []).slice(),
          repeated_key: x.repeated_key || null,
          teacher_only: !!x.teacher_only,
          prompt_translations: x.prompt_translations || {},
        };
      });
    return save(toCid, {
      kind: src.kind,
      title: src.title,
      template_id: src.template_id || null,
      theme: src.theme || null,
      report_period: null,
      parent_id: null,
      opens_on: null,
      closes_on: null,
      is_on: false,
      myed_comment: src.myed_comment || null,
      questions: questions,
    }).then(function (row) {
      // A class not read yet is read whole when it is opened, not from this one row.
      if (!_demo() && !wasLoaded) {
        delete _byCourse[toCid];
        delete _at[toCid];
      }
      return row;
    });
  }

  /* Off; on but not open yet; on but past its closing date (shown as Off);
     or in the students' Reflect tab, with until when. */
  function status(
    q: { id?: string; is_on?: boolean; opens_on?: string | null; closes_on?: string | null } | null | undefined,
    today?: string,
  ) {
    var d = today || _todayIso();
    var fmt = function (iso: string) {
      var t = new Date(iso + 'T12:00:00');
      return isNaN(t as unknown as number) ? iso : t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
    };
    if (!q || !q.is_on) return { state: 'off', text: 'Off' };
    if (q.closes_on && q.closes_on < d) return { state: 'closed', text: 'Closed ' + fmt(q.closes_on) };
    if (q.opens_on && q.opens_on > d) return { state: 'upcoming', text: 'Opens ' + fmt(q.opens_on) };
    return {
      state: 'open',
      text: 'In Students’ Reflect Tab',
      until: q.closes_on ? 'Until ' + fmt(q.closes_on) : 'Until you turn it off',
    };
  }

  /* Whether students see it in their Reflect tab today. */
  function visible(
    q: { id?: string; is_on?: boolean; opens_on?: string | null; closes_on?: string | null } | null | undefined,
    today?: string,
  ) {
    return status(q, today).state === 'open';
  }

  function _reset() {
    _byCourse = {};
    _loading = {};
    _at = {};
    _templates = null;
  }

  return {
    template: template,
    reflectionTemplate: reflectionTemplate,
    courseGrade: courseGrade,
    periodFor: periodFor,
    list: list,
    loaded: loaded,
    load: load,
    find: find,
    refreshIfStale: refreshIfStale,
    save: save,
    saveCustom: saveCustom,
    turnOn: turnOn,
    setOn: setOn,
    remove: remove,
    copyTo: copyTo,
    status: status,
    visible: visible,
    _reset: _reset,
  };
})();
if (typeof window !== 'undefined') window.Questionnaires = Questionnaires;
