import type { StudentId } from '../../../data-api/ids.ts';
import { count } from '../model/panel.ts';
import type { PartKey } from '../model/partList.ts';
import { leaveOff, readRows } from '../model/rows.ts';
import { nameOf, rename, rowsOff, setRowsOff, switchPart } from '../model/setup.ts';
import { choicesOf } from '../model/choices.ts';
import { readReportCard } from '../../../data-api/reportCard.ts';
import { readShownReport } from '../model/shown.ts';
import type { Gone, OnPage } from './onPage.ts';
import type { PrintReportsPage } from './usePrintReports.ts';
import type { Soon } from './useSoon.ts';

export const partOf = (key: PartKey): string => `[data-pages] [data-part="${key}"]`;

/** The one after it on the page, else the one before, so the keyboard has somewhere to go. */
function besideIn(all: string, name: string, now: string): string | null {
  const found = [...document.querySelectorAll<HTMLElement>(`[data-pages] ${all}`)].map(({ dataset }) => dataset[name]);
  const names = [...new Set(found)];
  const at = names.indexOf(now);
  return names[at + 1] ?? names[at - 1] ?? null;
}

const ROWS: readonly PartKey[] = ['assessments', 'proficiency', 'learner-dimensions'];

type Acts = Pick<OnPage, 'nameOf' | 'hide' | 'goneFrom' | 'takeOff' | 'canTakeOff' | 'rename'>;

/** Taking parts and rows off a report where they print, and putting them back. */
export function usePageActs(
  page: PrintReportsPage,
  soon: Soon,
  say: (words: string) => void,
  choose: () => void,
): Acts {
  const { classId, report, setup, change, kind, scope, shown } = page;
  const whose = scope && shown ? `for ${shown.shortName}` : 'for everyone';
  const rowsOf = (key: PartKey) => (shown ? readRows(classId, shown.id, report, setup, key) : []);
  const isMissingOnly = () => {
    const card = shown && readReportCard(classId, shown.id, report).card;
    return card && choicesOf(setup, card, shown.id).assessments.onlyMissing;
  };
  return {
    nameOf: key => nameOf(key, kind),
    canTakeOff: key => ROWS.includes(key) && (key !== 'assessments' || !isMissingOnly()),
    hide: key => {
      const next = besideIn('[data-part]', 'part', key);
      change(switchPart(setup, key, false, scope), `Hid ${nameOf(key, kind)}`);
      say(`Hid ${nameOf(key, kind)}.`);
      if (next) soon({ find: `[data-part="${next}"] [data-frame]` });
    },
    takeOff: (key, row) => {
      if (!shown) return;
      const next = besideIn('[data-take-off]', 'takeOff', `${key}|${row.id}`);
      const isSame = next?.startsWith(`${key}|`);
      const at = { shown: shown.id, scope };
      change(leaveOff(setup, key, rowsOf(key), row, true, at), `Removed ${row.name} ${whose}`);
      soon({ find: isSame ? `[data-take-off="${next ?? ''}"]` : `[data-part="${key}"] [data-frame]` });
    },
    rename: (key, title) => change(rename(setup, key, title), `Renamed ${nameOf(key, kind)}`),
    goneFrom: key => {
      if (!shown || !ROWS.includes(key)) return null;
      return goneRows(page, shown.id, key, whose, rowsOf(key), choose);
    },
  };
}

function goneRows(
  { setup, change, kind, scope }: PrintReportsPage,
  shown: StudentId,
  key: PartKey,
  whose: string,
  known: ReturnType<typeof readRows>,
  choose: () => void,
): Gone | null {
  const { byClass, byStudent } = rowsOff(setup, key, known, shown);
  const n = byClass.length + byStudent.length;
  if (!n) return null;
  if (key === 'assessments') return { words: `${n} not listed · Choose…`, label: '', show: choose };
  // Show puts back this student's own, or the class's. Rows the class left off can't come back for one student.
  const own = byStudent.length > 0 && (scope !== null || !byClass.length);
  if (scope && !own) return { words: `${n} removed for the class`, label: '', show: null };
  const back = own ? byStudent.length : byClass.length;
  return {
    words: `${n} removed · Show`,
    label: `Show the ${count(n, 'removed row', 'removed rows')} in ${nameOf(key, kind)}`,
    show: () =>
      change(
        setRowsOff(setup, key, [], own ? shown : null),
        `Put back ${count(back, 'row', 'rows')} in ${nameOf(key, kind)} ${whose}`,
      ),
  };
}

/** Adds a part and goes to it. One with nothing for this student is told to a screen reader. */
export function addPart(page: PrintReportsPage, key: PartKey, soon: Soon, say: (words: string) => void): void {
  const { classId, shown, report, setup, scope, kind } = page;
  const name = nameOf(key, kind);
  page.change(switchPart(setup, key, true, scope), `Added ${name}`);
  if (!shown) return;
  const parts = readShownReport(classId, shown.id, report).report?.parts ?? [];
  if (parts.some(part => part.key === key)) soon({ find: `[data-part="${key}"] [data-frame]`, isFlashed: true });
  else say(`${name} has nothing to print for ${shown.shortName}.`);
}
