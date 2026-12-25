/** Today's One Report really drawn (teacher/report-one.ts), and the new report's parts, each read into one shape for
 * tests/report-card-same-as-today.test.js. What today's page draws and the new parts don't build yet is read too, and named. */
import { LABELS } from '../../features/print-reports/model/labels.ts';

const stage = () => ({
  innerHTML: '',
  firstChild: { offsetHeight: 50 },
  querySelectorAll: () => [],
});
export const text = el => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const texts = (el, selector) => [...el.querySelectorAll(selector)].map(text);
const cells = row => [...row.children].map(text);

/* ── Today's page, read back from what it draws ── */

function drawnRow(row) {
  if (row.classList.contains('report-ct-group')) return `# ${text(row)}`;
  return cells(row).join(' | ');
}

/** A difference found here, and sent to be decided. With every competency under a folder's heading left off, today's page
 * means to take the heading off too (teacher/report-one.ts, _tidy), but leaves it when the next row is another folder's own.
 * The new parts always take it off. A folder's own row is under no heading, so one straight after is that and nothing else. */
const isBareHeading = row =>
  row.classList.contains('report-ct-group') && row.nextElementSibling?.classList.contains('report-prof-group');

/** Two differences in the columns that say how a student stood before, each one of today's faults that isn't copied
 * (docs/plans/reporting-print-parity.md, "Bugs today"):
 * - Start of Term counted work in a 0% category, which Now does not. In a class with one, neither side is compared.
 * - The course grade of the last report ignored that report's own IE or No Letter Grade. And in a Letter class the Change
 *   beside a grade either report holds back so gives that grade away: the new part says "—" there, and only there. */
const hasWorkForNothing = CID => getCategories(CID).some(({ weight }) => !Number(weight));
export const beforeIsCompared = (CID, titles) => !(titles[1] === 'Start of Term' && hasWorkForNothing(CID));

function overallToday(CID, sid, drawn, beforeTitle, report) {
  const mode = courseGradeMode(CID);
  const last = previousReportTerm(CID);
  if (mode === 'proficiency' || !last || beforeTitle === 'Start of Term') return drawnRow(drawn);
  const [name, before, now, change, ...others] = cells(drawn);
  const read = term => {
    const own = studentGradeText(CID, sid, `term-${term}`).text;
    return { own, isHeldBack: own !== studentGradeText(CID, sid).text };
  };
  const asOf = term => ReportScores.withReportScores('progress', () => readAsOfTerm(CID, term, () => read(term)));
  const wasTold = asOf(last.ordinal);
  const isGivenAway = mode === 'letter' && change?.endsWith('%') && (wasTold.isHeldBack || asOf(report).isHeldBack);
  const all = [name, wasTold.own || '—', now, isGivenAway ? '—' : change, ...others];
  return all.filter(cell => cell !== undefined).join(' | ');
}

/** Today's two lines name as tied competencies that print one figure out of 4 (in a Both class, one word) but not one
 * percent, with the first one's percent. The new lines name only those that print the same percent, as the table does. */
function hasUnevenTie(CID, sid) {
  const reads = courseGradeMode(CID) === 'letter' ? printedLevel : roundLevel;
  const levels = ReportScores.withReportScores('progress', () => [
    ...getSections(CID).map(({ id }) => getSectionProficiency(CID, sid, id)),
    ...getGroupedSections(CID).groups.map(({ group }) => getGroupProficiency(CID, sid, group.id)),
  ]);
  return levels.some(a =>
    levels.some(b => reads(a) === reads(b) && studentLevelText(CID, a) !== studentLevelText(CID, b)),
  );
}

function drawnStanding(box, CID, sid, report) {
  const rows = [...box.querySelectorAll('table.report-prof tbody tr')];
  if (!rows.length && !box.querySelector('table')) return null;
  const overall = rows.find(row => row.classList.contains('report-prof-overall'));
  // A long table prints side by side, under two headings.
  const titles = cells(box.querySelector('thead tr')).map(
    title => ({ Start: 'Start of Term', Work: 'Pieces of Work' })[title] ?? title,
  );
  return {
    title: text(box.querySelector('.report-block-title')),
    titles,
    facts: texts(box, '.report-prof-fact'),
    overall: overall ? overallToday(CID, sid, overall, titles[1], report) : null,
    rows: rows.filter(row => row !== overall && !isBareHeading(row)).map(drawnRow),
  };
}

function drawnList(box) {
  if (!box.querySelector('.report-block-title')) return null;
  const heads = [...box.querySelectorAll('.gr-ghead')];
  const lines = [...box.querySelectorAll('.gr-ghead, .gr-row:not(.gr-head)')].map(el =>
    heads.includes(el)
      ? `# ${texts(el, 'span').join(' / ')}`
      : [el.getAttribute('data-row'), el.classList.contains('gr-missing'), ...cells(el)],
  );
  return {
    title: text(box.querySelector('.report-block-title')),
    columns: box.querySelector('.gr-head') ? cells(box.querySelector('.gr-head')) : null,
    none: text(box.querySelector('.gr-none')),
    // The second column starts by repeating its group's heading, which is layout.
    lines: lines.filter(line => !String(line).endsWith(' (continued)')),
  };
}

/** The one difference, which Colin decided (docs/DECISIONS.md, "Reporting polish" 2: Only Missing Work lists every missing
 * piece). With Last 10 today's page stops at ten. So the list to match is today's own for the year, and what today's page
 * prints must be exactly the ten newest of it: `cut` says which pieces those are, and how many there should be. */
function missingWork(drawPart, { options }) {
  const { missingOnly, range } = options.assessments;
  if (!missingOnly || range !== 'last10') return null;
  const plain = { organize: 'list', order: 'oldest', columns: 'one', numbers: false, date: false };
  const titles = asked => drawnList(drawPart('assessments', { ...asked, ...plain })).lines.map(([, , title]) => title);
  return { cut: titles({ range }), all: titles({ range: 'all' }) };
}

/** Every student of the class, as today's page draws a report. */
export function drawToday(CID, model, report, name) {
  const ctx = { termId: `term-${report}`, termLabel: name };
  const inView = getActiveTerm(CID)?.ordinal ?? null;
  const drawn = getStudents(CID).map(student => {
    setActiveTerm(CID, report);
    const box = (key, asked = {}) => {
      const made = document.createElement('div');
      const assessments = { ...model.options.assessments, ...asked };
      const setUp = { ...model, options: { ...model.options, assessments } };
      made.innerHTML = ReportOne.partHtml(setUp, key, CID, student, ctx, stage());
      return made;
    };
    const top = box('header');
    const continued = document.createElement('div');
    continued.innerHTML = ReportBlocks.renderContinuedLine(CID, student, model.options.header);
    const grid = [...box('category-summary').querySelectorAll('.gr-row')].map(cells);
    const standing = box('proficiency');
    const missing = missingWork(box, model);
    return {
      hasBareHeading: [...standing.querySelectorAll('tbody tr')].some(isBareHeading),
      missing,
      hasUnevenTie: hasUnevenTie(CID, student.id),
      said: {
        title: text(top.querySelector('.report-course-title')),
        name: text(top.querySelector('.report-student-name')),
        details: texts(top, '.report-header-k + span'),
        labels: texts(top, '.report-header-k'),
        hasCode: top.querySelector('.report-code-qr') !== null,
        continued: text(continued),
        grade: texts(box('course-grade'), '.gr-term > span'),
        categories: grid.length ? grid : null,
        standing: drawnStanding(standing, CID, student.id, report),
        list: drawnList(box('assessments', missing ? { range: 'all' } : {})),
      },
    };
  });
  setActiveTerm(CID, inView);
  return drawn;
}

/* ── The new parts, in the same shape ── */

function listShown(list) {
  if (!list) return null;
  const isEmpty = list.groups.length === 0;
  return {
    title: list.title,
    columns: isEmpty ? null : list.columns.map(({ title }) => title),
    none: isEmpty ? `${LABELS.none} ${list.noneAsOf}` : '',
    lines: list.groups.flatMap(({ heading, grade, rows }) => [
      ...(heading ? [`# ${[heading, grade].filter(Boolean).join(' / ')}`] : []),
      // Missing Work's rows can't be left off, so today's name no piece. Each title is only one piece's.
      ...rows.map(row => [list.title === 'Missing Work' ? null : row.id, row.status === 'missing', ...row.cells]),
    ]),
  };
}

function categoriesShown({ hasWeights, gradeTitle, rows }) {
  const heads = [LABELS.category, ...(hasWeights ? [LABELS.weight] : []), LABELS.assessments, gradeTitle];
  const shown = ({ name, weight, assessments, grade }) => [name, ...(weight ? [weight] : []), `${assessments}`, grade];
  return [heads, ...rows.map(shown)];
}

function standingShown({ nameTitle, beforeTitle, hasChange, hasPieces, overall, groups }, facts) {
  const row = ({ name, count, before, now, change, pieces }) =>
    [
      [name, count].filter(Boolean).join(' · '),
      before,
      now,
      ...(hasChange ? [change] : []),
      ...(hasPieces ? [`${pieces}`] : []),
    ].join(' | ');
  return {
    title: LABELS.proficiency,
    titles: [
      nameTitle,
      beforeTitle,
      LABELS.now,
      ...(hasChange ? [LABELS.change] : []),
      ...(hasPieces ? [LABELS.pieces] : []),
    ],
    facts: facts.map(({ title, words }) => `${title} ${words}`),
    overall: overall && row(overall),
    rows: groups.flatMap(({ heading, rows }) => [...(heading ? [`# ${heading}`] : []), ...rows.map(row)]),
  };
}

export function shown({ parts }) {
  const { letterhead, courseGrade, categories, competencies } = parts;
  return {
    title: letterhead.title,
    name: letterhead.name,
    details: letterhead.details.map(({ value }) => value),
    labels: letterhead.details.map(({ label }) => label),
    hasCode: letterhead.hasStudentPageCode,
    continued: parts.continuedLine,
    grade: [courseGrade.label, courseGrade.grade],
    categories: categories && categoriesShown(categories),
    standing: competencies && standingShown(competencies, parts.facts),
    list: listShown(parts.assessments),
  };
}
