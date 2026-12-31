// Report a Problem: a report to whoever looks after FullVision. One written with no internet waits on this device and goes
// later, and the sync dot shows it until then. It is no change to a class, so it has a list of its own, in localStorage.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { note } from './news.ts';
import { wasAnswered } from '../layer/change.ts';
import { takeBefore } from '../layer/before.ts';
import type { TeacherId } from '../layer/ids.ts';
import type { OldSave } from '../layer/old-save.ts';
import { keepHere, readHere } from './device.ts';
import { Refused, savedTeacher, submitReport } from './session.ts';

export interface Report {
  /** The name of the page the teacher was on. */
  readonly page: string;
  readonly message: string;
  readonly browser: string;
  readonly appVersion: string;
}

interface Waiting {
  /** The server takes a second one of the same id as the first. */
  readonly id: string;
  readonly teacher: string;
  readonly report: Report;
  /** The server turned it down. It is tried once more the next time FullVision opens. */
  readonly isRefused: boolean;
}

/** Sign Out clears it with every other fv- key (shared/supabase.ts). */
const KEY = 'fv-problem-reports';
/** Milliseconds a slow server is given to answer. */
const LONGEST_WAIT = 8000;
/** Milliseconds between tries. The last goes on. */
const WAITS = [1000, 5000, 30_000, 60_000] as const;

/** Those this device had no room to keep: they are only on this page. */
let onThisPage: readonly Waiting[] = [];

function toWaiting(row: unknown): Waiting {
  const { id, teacher, report, isRefused } = fieldsOf(row);
  const { page, message, browser, appVersion } = fieldsOf(report);
  return {
    id: textOf(id),
    teacher: textOf(teacher),
    report: { page: textOf(page), message: textOf(message), browser: textOf(browser), appVersion: textOf(appVersion) },
    isRefused: isRefused === true,
  };
}

function readKept(): readonly Waiting[] {
  try {
    return listOf(JSON.parse(readHere(KEY) ?? '[]')).map(toWaiting);
  } catch {
    return []; // it can't be read, so there is none to send
  }
}

/** This teacher's, the oldest first. */
function mine(teacher = savedTeacher()?.id): readonly Waiting[] {
  return [...readKept(), ...onThisPage].filter(each => each.teacher === teacher);
}

/** False when this device has no room for it. */
function isKept(waiting: Waiting): boolean {
  const words = JSON.stringify([...readKept(), waiting]);
  keepHere(KEY, words);
  return readHere(KEY) === words;
}

function keep(waiting: Waiting): void {
  if (!isKept(waiting)) onThisPage = [...onThisPage, waiting];
  note({ saving: true });
}

/** Null takes it off. */
function change(id: string, to: Waiting | null): void {
  const put = (all: readonly Waiting[]) => all.flatMap(each => (each.id === id ? (to ?? []) : each));
  keepHere(KEY, JSON.stringify(put(readKept())));
  onThisPage = put(onThisPage);
  note({ saving: true });
}

/** Whether one has yet to go. */
export const isReportWaiting = (): boolean => mine().some(({ isRefused }) => !isRefused);

/** Those of this teacher's that signing out would lose. */
export const reportIds = (teacher: TeacherId | null): readonly string[] =>
  mine(teacher ?? undefined).map(({ id }) => id);

/** Whether the server answered that it won't have it, and isn't only in trouble for now. */
function isTurnedDown(failure: unknown): boolean {
  if (!wasAnswered(failure)) return false;
  const status = numberOf(fieldsOf(failure)['status']) ?? 0;
  return status < 500 && ![401, 408, 429].includes(status);
}

/** 'over': the sign-in has ended, so nothing more is asked. */
async function sendOne(waiting: Waiting): Promise<'done' | 'late' | 'over'> {
  try {
    await submitReport(waiting.id, waiting.report);
    change(waiting.id, null);
    return 'done';
  } catch (failure) {
    if (failure instanceof Refused) return 'over';
    if (!isTurnedDown(failure)) return 'late';
    if (waiting.isRefused) reportError(failure); // twice now, so it is let go
    change(waiting.id, waiting.isRefused ? null : { ...waiting, isRefused: true });
    return 'done';
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
let tries = 0;

async function sendEach(those: readonly Waiting[]): Promise<void> {
  clearTimeout(timer);
  let isLate = false;
  for (const waiting of those) {
    const came = await sendOne(waiting);
    if (came === 'over') return;
    if (came === 'late') isLate = true;
  }
  if (!isLate) {
    tries = 0;
    return;
  }
  timer = setTimeout(sendAgain, WAITS[Math.min(tries, WAITS.length - 1)]);
  tries += 1;
}

let sending = Promise.resolve();
/** Sends what waits, after any being sent now. `isStart`: what was turned down before is tried again too. */
export function sendReports(isStart = false): Promise<void> {
  if (navigator.onLine === false) return sending; // they go when it is back
  sending = sending.then(() => sendEach(mine().filter(({ isRefused }) => isStart || !isRefused))).catch(reportError);
  return sending;
}
function sendAgain(): void {
  if (isReportWaiting()) sendReports().catch(reportError);
}
window.addEventListener('online', sendAgain);
document.addEventListener('visibilitychange', () => !document.hidden && sendAgain());

/** A save in the outbox of the app before Dec 29 2026: whether it is a report of this teacher's, now in the list here. */
function isTaken({ id, owner, endpoint, payload }: OldSave): boolean {
  const teacher = savedTeacher()?.id;
  if (endpoint !== 'submit_support_report' || !teacher || owner !== teacher) return false;
  if (readKept().some(each => each.id === id)) return true;
  const { p_page: page, p_message: message, p_browser: browser, p_app_version: appVersion } = fieldsOf(payload);
  return isKept(toWaiting({ id, teacher, report: { page, message, browser, appVersion } }));
}

/** Sends the reports that app still had. One that can't be moved stays there, counted at Sign Out, for the next time. */
export async function sendFromBefore(): Promise<void> {
  await takeBefore(isTaken).catch(() => undefined);
  if (!isReportWaiting()) return;
  note({ saving: true });
  await sendReports();
}

/** True once the server has it. False when it is kept here, to go later. */
export async function sendReport(report: Report): Promise<boolean> {
  const teacher = savedTeacher()?.id ?? '';
  const id = crypto.randomUUID();
  keep({ id, teacher, report, isRefused: false });
  const wait = navigator.onLine ? LONGEST_WAIT : 0;
  await Promise.race([sendReports(), new Promise(resolve => setTimeout(resolve, wait))]);
  return !mine().some(each => each.id === id);
}
