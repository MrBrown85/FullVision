// scripts/mutate/report.mjs: the written report of a mutation run (scripts/mutate.mjs). Pure: results in, text out,
// in a fixed order (functions by survivors, most first, then by name; survivors by line), so two runs compare with diff.

/** Killed, timed-out and crashed mutants count as caught; survived and not-reached as missed. */
export function score(results) {
  const counts = { killed: 0, timeout: 0, crashed: 0, survived: 0, 'no-coverage': 0, invalid: 0 };
  for (const r of results) counts[r.status] = (counts[r.status] || 0) + 1;
  const caught = counts.killed + counts.timeout + counts.crashed;
  // A mutant that does not parse is left out of the score (a bug in mutants.mjs, named in the report).
  const total = results.length - counts.invalid;
  return { ...counts, caught, total, percent: total ? Math.round((caught / total) * 1000) / 10 : 0 };
}

/** Survivors (and mutants no test reached) grouped by function: [{ fn, firstLine, mutants }], most first. */
export function survivorsByFunction(results) {
  const groups = new Map();
  for (const r of results) {
    if (r.status !== 'survived' && r.status !== 'no-coverage') continue;
    if (!groups.has(r.fn)) groups.set(r.fn, []);
    groups.get(r.fn).push(r);
  }
  return [...groups.entries()]
    .map(([fn, mutants]) => ({
      fn,
      firstLine: Math.min(...mutants.map(m => m.line)),
      mutants: mutants.sort((a, b) => a.line - b.line || a.column - b.column || a.id - b.id),
    }))
    .sort((a, b) => b.mutants.length - a.mutants.length || a.fn.localeCompare(b.fn));
}

/** A run stopped part way, or a merge missing a shard: say so, since the score covers only what ran. */
const partial = (results, meta) =>
  meta.expected && results.length < meta.expected
    ? [`**Partial: ${results.length} of ${meta.expected} mutants ran; the score covers those only.**`, '']
    : [];

const code = s => '`' + String(s).replace(/`/g, 'ˋ').replace(/\s+/g, ' ') + '`';

/** One survivor's line: where, the original text around the change and the mutated text. */
function survivorLine(file, m) {
  const where = `${file}:${m.line}:${m.column}`;
  const note = m.status === 'no-coverage' ? ' (no test reached it)' : '';
  return `- ${where} ${m.operator}: ${code(m.contextBefore)} → ${code(m.contextAfter)}${note}`;
}

/** The score and the functions with the most survivors, for GitHub's step summary. */
export function renderSummary(results, meta, top = 20) {
  const s = score(results);
  const lines = [
    `## Mutation testing: ${meta.file}`,
    '',
    ...partial(results, meta),
    `Score: **${s.caught} of ${s.total} caught (${s.percent}%)**. Killed ${s.killed}, timed out or crashed ${s.timeout + s.crashed}, ` +
      `survived ${s.survived}, reached by no test ${s['no-coverage']}` +
      (s.invalid ? `, left out as not parseable ${s.invalid}.` : '.'),
    '',
    `Tests: ${meta.tests.length} files. Run time: ${meta.minutes} minutes on ${meta.workers} workers.`,
    '',
    `| Function | Survivors | First line |`,
    `| --- | ---: | ---: |`,
  ];
  for (const g of survivorsByFunction(results).slice(0, top))
    lines.push(`| ${g.fn.replace(/\|/g, '\\|')} | ${g.mutants.length} | ${g.firstLine} |`);
  return lines.join('\n') + '\n';
}

/** The whole report: score, then every survivor grouped by function. */
export function renderReport(results, meta) {
  const s = score(results);
  const byOperator = {};
  for (const r of results) {
    if (r.status === 'invalid') continue;
    const o = (byOperator[r.operator] = byOperator[r.operator] || { total: 0, caught: 0 });
    o.total++;
    if (r.status === 'killed' || r.status === 'timeout' || r.status === 'crashed') o.caught++;
  }
  const lines = [
    `# Mutation report: ${meta.file}`,
    '',
    ...partial(results, meta),
    `Commit ${meta.commit}. ${meta.tests.length} test files. ${meta.minutes} minutes on ${meta.workers} workers.`,
    '',
    `Score: ${s.caught} of ${s.total} caught (${s.percent}%). Killed ${s.killed}, timed out or crashed ${s.timeout + s.crashed}, ` +
      `survived ${s.survived}, reached by no test ${s['no-coverage']}` +
      (s.invalid ? `, left out as not parseable ${s.invalid}.` : '.'),
    '',
    'A survivor is a planted bug no test noticed: the rule at that line is one nothing protects. ' +
      'Some survivors change nothing a person could see (an equivalent mutant); read each before acting on it.',
    '',
    '## By kind of change',
    '',
    '| Change | Caught | Of | % |',
    '| --- | ---: | ---: | ---: |',
  ];
  for (const [op, o] of Object.entries(byOperator).sort((a, b) => a[0].localeCompare(b[0])))
    lines.push(`| ${op} | ${o.caught} | ${o.total} | ${Math.round((o.caught / o.total) * 1000) / 10} |`);
  lines.push('', '## Survivors by function', '');
  for (const g of survivorsByFunction(results)) {
    lines.push(`### ${g.fn} (${g.mutants.length})`, '');
    for (const m of g.mutants) lines.push(survivorLine(meta.file, m));
    lines.push('');
  }
  lines.push('## Test files', '');
  for (const t of meta.tests) lines.push(`- ${t}`);
  if (meta.left && meta.left.length) {
    lines.push('', 'Left out (they fail on the file as it is, or on a change that changes nothing):', '');
    for (const t of meta.left) lines.push(`- ${t}`);
  }
  return lines.join('\n') + '\n';
}

/** The line around a mutant before and after the change, trimmed, for a person to read. */
export function context(text, m) {
  const lineStart = text.lastIndexOf('\n', m.start - 1) + 1;
  let lineEnd = text.indexOf('\n', m.end);
  if (lineEnd < 0) lineEnd = text.length;
  // At most 50 characters either side of the change, so a long line still shows the change itself.
  const from = Math.max(lineStart, m.start - 50);
  const to = Math.min(lineEnd, m.end + 50);
  const head = text.slice(from, m.start);
  const tail = text.slice(m.end, to);
  const original = text.slice(m.start, m.end);
  const cut = s => (s.length > 160 ? s.slice(0, 77) + ' … ' + s.slice(-77) : s);
  return {
    contextBefore: (head + cut(original) + tail).trim(),
    contextAfter: (head + cut(m.replacement) + tail).trim(),
  };
}
