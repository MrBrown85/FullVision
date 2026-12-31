// @ts-check
/* The ready-made questionnaires (shared/questionnaire-templates.js), and what is said of one's dates. */
import { QUESTIONNAIRE_TEMPLATES } from './questionnaire-templates.ts';

export type QuestionnaireTemplate = {
  id: string;
  kind?: string;
  title?: string;
  theme?: string | null;
  myed_comment?: string | null;
  questions: RfQuestion[];
};
export const Questionnaires = (function () {
  'use strict';

  function template(id: string | null | undefined): QuestionnaireTemplate | null {
    return QUESTIONNAIRE_TEMPLATES.find(each => each.id === id) || null;
  }

  /* The reflection template for a grade and reporting period (1 November,
     2 March, 3 June). */
  function reflectionTemplate(grade: number | string, period: number | string) {
    return template('core-' + grade + '-' + period);
  }

  /* The class's grade as a number 8–12, or null for a range or none. */
  function courseGrade(course: { gradeLevel?: string | number | null } | null | undefined) {
    const m = /^\s*(\d{1,2})\s*$/.exec(String((course && course.gradeLevel) || ''));
    const g = m ? Number(m[1]) : null;
    return (g as number) >= 8 && (g as number) <= 12 ? g : null;
  }

  /* The reporting period a date falls in: September–December November's,
     January–March March's, April onward June's. */
  function periodFor(date: Date) {
    const m = (date || new Date()).getMonth() + 1;
    if (m >= 9) return 1;
    if (m <= 3) return 2;
    return 3;
  }

  function _todayIso() {
    const d = new Date();
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  }

  /* Off; on but not open yet; on but past its closing date (shown as Off);
     or in the students' Reflect tab, with until when. */
  function status(
    q: { id?: string; is_on?: boolean; opens_on?: string | null; closes_on?: string | null } | null | undefined,
    today?: string,
  ) {
    const d = today || _todayIso();
    const fmt = function (iso: string) {
      const t = new Date(iso + 'T12:00:00');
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

  return {
    template: template,
    reflectionTemplate: reflectionTemplate,
    courseGrade: courseGrade,
    periodFor: periodFor,
    status: status,
  };
})();
if (typeof window !== 'undefined') window.Questionnaires = Questionnaires;
