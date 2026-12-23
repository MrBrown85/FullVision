const mostFirst = groups => [...groups].sort(([, one], [, two]) => two.length - one.length);
const change = one => `${one.what}: ${one.old} → ${one.new}`;

/** What is left to match, as Markdown: how many in each state, then each part and how it differs. */
export function report(left, { approved, unseen, found }) {
  const lines = [
    '# The Rebuilt Gradebook Beside Today’s',
    '',
    `${left.length} differences. ${approved.length} more are approved, below. ${unseen} more are only in how a part is built: its picture is the same.`,
    '',
    '| View | State | Differences | Not there at rest | Pixels that differ, most in one window |',
    '| --- | --- | --- | --- | --- |',
  ];
  const inWindow = one => `${one.view} ${one.window} ${one.part} ${change(one)}`;
  const atRest = new Set(left.filter(({ state }) => state === 'At Rest').map(inWindow));
  for (const [where, all] of Map.groupBy(left, ({ view, state }) => `${view} | ${state}`)) {
    const parts = all.filter(({ what }) => what !== 'pixels that differ');
    const pixels = Math.max(0, ...all.filter(one => !parts.includes(one)).map(one => one.new));
    lines.push(`| ${where} | ${all.length} | ${parts.filter(one => !atRest.has(inWindow(one))).length} | ${pixels} |`);
  }
  for (const [part, all] of mostFirst(Map.groupBy(left, one => one.part))) {
    lines.push('', `## ${part}`, '');
    for (const [how, same] of mostFirst(Map.groupBy(all, change)))
      lines.push(`- ${how} (${same.length}×; ${same[0].view}, ${same[0].state}, ${same[0].window})`);
  }
  for (const [kind, all] of Map.groupBy(approved, one => one.kind)) {
    lines.push('', `## Approved: ${kind}`, '');
    for (const [why, same] of mostFirst(Map.groupBy(all, one => one.why))) lines.push(`- ${why} (${same.length}×)`);
  }
  return [...lines, '', '## Measured', '', found.sort().join(', '), ''].join('\n');
}
