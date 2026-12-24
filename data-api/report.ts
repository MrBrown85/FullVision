// Report a Problem: a report to whoever looks after FullVision. It is sent as every save is, so one written with no
// internet waits on this device and goes later, and the sync dot shows it until then.
import { fieldsOf } from './check.ts';
import './layer.ts';
import { submitSupportReport } from '../shared/data-server-calls.ts';

export interface Report {
  /** The name of the page the teacher was on. */
  readonly page: string;
  readonly message: string;
  readonly browser: string;
  readonly appVersion: string;
}

/** Milliseconds a slow server is given to answer. */
const LONGEST_WAIT = 8000;

/** True once the server has it. False when it is kept here, to go later. */
export async function sendReport(report: Report): Promise<boolean> {
  const wait = navigator.onLine ? LONGEST_WAIT : 0;
  const answer: unknown = await Promise.race([
    submitSupportReport(report),
    new Promise<null>(resolve => setTimeout(() => resolve(null), wait)),
  ]);
  return answer !== null && !fieldsOf(answer)['error'];
}
