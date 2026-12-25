// Measures a class's reports a few at a time, so typing and clicking never wait for them. Each is drawn whole once, off
// the screen, and again only when it says something else.
import { flushSync } from 'react-dom';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import type { ReportCardState } from '../../../data-api/reportCard.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { StudentReport } from '../model/report.ts';
import { readShownReport } from '../model/shown.ts';
import type { ReadStudent } from './readSides.ts';
import { readStudent } from './readSides.ts';
import { ReportToMeasure } from './ReportSheets.tsx';
import css from './Sheets.module.css';

export interface Laid extends ReadStudent {
  readonly report: StudentReport;
}

export interface Layouts {
  /** By student. One whose report changed keeps the last until it is measured again. */
  readonly laid: ReadonlyMap<StudentId, Laid>;
  /** Every student asked for is measured as their report now stands. */
  readonly isWhole: boolean;
  /** The class is being read again, and these are from before it: they stay on screen, and nothing prints from them. */
  readonly isHeld: boolean;
  /** Why there is nothing, when there is nothing. */
  readonly state: ReportCardState;
}

/** Whose reports, the one on screen first. */
export interface Asked {
  readonly classId: ClassId;
  readonly report: number;
  readonly students: readonly StudentId[];
}

/** How long to measure before giving the page a turn, in milliseconds. */
const TURN = 12;

const NONE_YET: Layouts = { laid: new Map(), isWhole: false, isHeld: false, state: 'coming' };

export class ClassLayouts {
  private now = NONE_YET;
  /** Measured so far, which the page is told of when `isBehind` ends. */
  private laid = new Map<StudentId, Laid>();
  private isBehind = false;
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stage: { readonly host: HTMLElement; readonly root: Root } | null = null;
  private asked = '';

  readonly read = (): Layouts => this.now;

  readonly listen = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Asks again after any change: a report that says the same is not measured again. */
  readonly ask = (asked: Asked): void => {
    clearTimeout(this.timer);
    const whose = `${asked.classId}|${asked.report}`;
    // Nobody's sheets from another class or report are ever shown for this one's.
    if (whose !== this.asked) {
      this.laid = new Map();
      this.isBehind = false;
      this.tell(NONE_YET);
    }
    this.asked = whose;
    this.timer = setTimeout(() => this.go(asked, 0), 0);
  };

  /** Every report asked for, measured now: what prints is from the data as it is. */
  readonly finish = (asked: Asked): Layouts => {
    clearTimeout(this.timer);
    this.go(asked, 0, Infinity);
    return this.now;
  };

  readonly close = (): void => {
    clearTimeout(this.timer);
    const { stage } = this;
    this.stage = null;
    // React may be drawing the page this is called from.
    setTimeout(() => {
      stage?.root.unmount();
      stage?.host.remove();
    }, 0);
  };

  private tell(next: Layouts): void {
    this.now = next;
    for (const listener of this.listeners) listener();
  }

  private go(asked: Asked, from: number, turn = TURN): void {
    const ends = performance.now() + turn;
    const { classId, report, students } = asked;
    const { laid } = this;
    let state: ReportCardState = this.now.state;
    let at = from;
    let isNew = this.isBehind;
    let isHeld = from > 0 && this.now.isHeld;
    for (; at < students.length && (at === from || performance.now() < ends); at++) {
      const id = students[at];
      if (!id) continue;
      const read = readShownReport(classId, id, report);
      if (read.state === 'coming' && turn === TURN && laid.has(id)) {
        isHeld = true;
        continue;
      }
      state = read.state;
      if (!read.report) isNew = laid.delete(id) || isNew;
      else if (laid.get(id)?.report !== read.report) {
        laid.set(id, { report: read.report, ...this.measure(read.report) });
        isNew = true;
      }
    }
    const isDone = at >= students.length;
    const isWhole = isDone && !isHeld;
    for (const id of isDone ? laid.keys() : []) if (!students.includes(id)) isNew = laid.delete(id) || isNew;
    // The page is drawn again for the first, which is on screen, and once more when all are done: not for each between.
    this.isBehind = isNew && from > 0 && !isDone;
    const { now } = this;
    const isOther = isWhole !== now.isWhole || isHeld !== now.isHeld || state !== now.state;
    if (!this.isBehind && (isNew || isOther)) this.tell({ laid: new Map(laid), isWhole, isHeld, state });
    if (!isDone) this.timer = setTimeout(() => this.go(asked, at), 0);
  }

  private measure(report: StudentReport): ReadStudent {
    if (!this.stage) {
      const host = document.createElement('div');
      host.className = css['stage'] ?? '';
      host.inert = true;
      document.body.append(host);
      this.stage = { host, root: createRoot(host) };
    }
    const { host, root } = this.stage;
    flushSync(() => root.render(<ReportToMeasure report={report} />));
    const drawn = host.querySelector<HTMLElement>('[data-report]');
    if (!drawn) throw new Error('A report was not drawn, so it can’t be measured.');
    return readStudent(drawn);
  }
}
