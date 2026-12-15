// @ts-check
/* Cuts the browser tests into shards by measured time.
 *
 *   node scripts/e2e-shard.mjs <shard> <count> <locations-file>
 *       prints this shard's test locations (file:line), one per line.
 *   node scripts/e2e-shard.mjs --refresh <run-log> > scripts/e2e-shard-times.json
 *       rebuilds the timing file from the "Run Playwright" output of a CI run
 *       (`gh run view <id> --log`, list reporter lines ending in "(1.2s)").
 *
 * The timing file maps each test location to the seconds its tests took.
 * Longest locations are dealt first, each to the shard with the least so far,
 * so the slowest shard is close to the average. A location the file does not
 * know (a new test, or a line that moved) is weighed at its spec file's
 * average, or the overall median. Every location lands in exactly one shard
 * whatever the weights are; the workflow's count check still proves it. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/* WebKit's shards use their own timings (E2E_SHARD_TIMES=scripts/e2e-shard-times-webkit.json): Linux WebKit draws in
   software, so its tests take several times as long as Chromium's, and by a different amount each. */
const TIMES = process.env.E2E_SHARD_TIMES || fileURLToPath(new URL('./e2e-shard-times.json', import.meta.url));

/** @param {string[]} locations @param {Record<string, number>} times @returns {Map<string, number>} */
export function weigh(locations, times) {
  const byFile = new Map();
  for (const [loc, s] of Object.entries(times)) {
    const file = loc.slice(0, loc.lastIndexOf(':'));
    const got = byFile.get(file) || [0, 0];
    byFile.set(file, [got[0] + s, got[1] + 1]);
  }
  const all = Object.values(times).sort((a, b) => a - b);
  const median = all.length ? all[Math.floor(all.length / 2)] : 1;
  const out = new Map();
  for (const loc of locations) {
    const file = loc.slice(0, loc.lastIndexOf(':'));
    const f = byFile.get(file);
    out.set(loc, times[loc] ?? (f ? f[0] / f[1] : median));
  }
  return out;
}

/** @param {string[]} locations in list order @param {number} count @param {Record<string, number>} times @returns {string[][]} */
export function deal(locations, count, times) {
  const unique = [...new Set(locations)];
  const weight = weigh(unique, times);
  const order = [...unique].sort((a, b) => (weight.get(b) ?? 0) - (weight.get(a) ?? 0) || (a < b ? -1 : 1));
  const load = Array(count).fill(0);
  /** @type {Set<string>[]} */
  const sets = Array.from({ length: count }, () => new Set());
  for (const loc of order) {
    let at = 0;
    for (let i = 1; i < count; i++) if (load[i] < load[at]) at = i;
    sets[at].add(loc);
    load[at] += weight.get(loc) ?? 0;
  }
  return sets.map(set => unique.filter(loc => set.has(loc)));
}

/** @param {string} log @returns {Record<string, number>} */
export function timesFromLog(log) {
  /** @type {Record<string, number>} */
  const t = {};
  const re = /[✓✘-]\s+\d+ \[[^\]]+\] › (e2e\/[^ ]+?:\d+):\d+ › .*\(([\d.]+)(ms|s|m)\)\s*$/;
  for (const line of log.split('\n')) {
    const m = re.exec(line);
    if (!m) continue;
    const scale = { ms: 0.001, s: 1, m: 60 }[/** @type {'ms' | 's' | 'm'} */ (m[3])];
    t[m[1]] = (t[m[1]] || 0) + Number(m[2]) * scale;
  }
  const sorted = Object.keys(t).sort();
  return Object.fromEntries(sorted.map(k => [k, Math.round(t[k] * 10) / 10]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [a, b, c] = process.argv.slice(2);
  if (a === '--refresh') {
    process.stdout.write(JSON.stringify(timesFromLog(readFileSync(b, 'utf8')), null, 0).replace(/,"/g, ',\n"') + '\n');
  } else {
    const shard = Number(a);
    const count = Number(b);
    if (!(shard >= 1 && shard <= count) || !c) {
      console.error('usage: e2e-shard.mjs <shard> <count> <locations-file>');
      process.exit(2);
    }
    const locations = readFileSync(c, 'utf8').split('\n').filter(Boolean);
    const times = JSON.parse(readFileSync(TIMES, 'utf8'));
    process.stdout.write(
      deal(locations, count, times)
        [shard - 1].map(l => l + '\n')
        .join(''),
    );
  }
}
