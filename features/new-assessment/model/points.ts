// Max Points as typed, read as today's form reads it (teacher/assign-form-checks.ts).

const MOST_POINTS = 9999;

/** More than 0 and up to 9,999, decimals and all. Null for anything else. */
export function pointsFrom(text: string): number | null {
  const points = Number(text);
  return points > 0 && points <= MOST_POINTS ? points : null;
}
