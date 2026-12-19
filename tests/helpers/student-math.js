/**
 * The packed grade math as the student-submit function holds it (scripts/build-student-math.mjs), in a context of its
 * own with standard JavaScript only: no window, document or storage, as on the server. tests/setup.js puts the
 * teacher's data layer on this process's globals, which the pack would otherwise write over.
 *
 * packedMath({ now }) returns the StudentMath that handler.ts takes. `now` (a time string) fixes the pack's clock.
 */
import vm from 'node:vm';
import { packStudentMath } from '../../scripts/build-student-math.mjs';

let packed = null;

/** Fixes a context's clock at `now` (a time string). */
export function pinClock(ctx, now) {
  vm.runInContext(
    `Date = (function (Real, fixed) {
      function D(...a) { return new.target ? new Real(...(a.length ? a : [fixed])) : new Real(fixed).toString(); }
      D.prototype = Real.prototype; D.now = () => fixed; D.parse = Real.parse; D.UTC = Real.UTC;
      return D;
    })(Date, ${Date.parse(now)});`,
    ctx,
  );
}

export async function packedMath({ now } = {}) {
  packed = packed || (await packStudentMath());
  const ctx = vm.createContext({ console });
  if (now) pinClock(ctx, now);
  // A module's own names stay its own, so it runs inside a function here. Its exports are on its global object
  // already, and the fingerprint is put there.
  const code = packed.text.replace(/^export \{[^}]*\};$/m, '').replace(/^export const /m, 'globalThis.');
  vm.runInContext('(function () {' + code + '\n})();', ctx, { filename: 'student-math.gen.js' });
  return { FINGERPRINT: ctx.FINGERPRINT, StudentData: ctx.StudentData, StudentView: ctx.StudentView, ctx };
}
