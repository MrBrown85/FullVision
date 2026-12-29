// What an app that crashed in the simulator was doing, for .github/workflows/ios.yml: a screen test that fails because the
// app has gone says only that a button never came. macOS keeps a report of each crash; this prints why and where.
//
//   node scripts/ios-crashes.mjs [--since MINUTES] [FOLDER]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const FRAMES = 30;

/** One report (.ips: a line about it, then the report itself, both JSON) in a few lines. */
export function crashOf(text) {
  const report = JSON.parse(text.slice(text.indexOf('\n') + 1));
  const images = report.usedImages || [];
  const thread = (report.threads || [])[report.faultingThread ?? 0] || {};
  const why = [
    `${report.procName}: ${report.exception?.type ?? ''} ${report.exception?.signal ?? ''}`.trim(),
    report.termination?.indicator,
    ...Object.values(report.asi || {}).flat(),
  ];
  // An uncaught exception was thrown somewhere else than where the app stopped.
  const frames = (report.lastExceptionBacktrace || thread.frames || []).slice(0, FRAMES).map(frame => {
    const at = frame.sourceFile ? ` ${frame.sourceFile}:${frame.sourceLine}` : '';
    return `  ${images[frame.imageIndex]?.name ?? '?'} ${frame.symbol ?? frame.imageOffset}${at}`;
  });
  return [...why.filter(Boolean), ...frames].join('\n');
}

if (process.argv[1]?.endsWith('ios-crashes.mjs')) {
  const at = process.argv.indexOf('--since');
  const since = Date.now() - (at > 0 ? Number(process.argv[at + 1]) : 60) * 60000;
  const folder = process.argv.slice(2).find((arg, i, all) => !arg.startsWith('--') && all[i - 1] !== '--since');
  const from = folder || join(homedir(), 'Library/Logs/DiagnosticReports');
  let names = [];
  try {
    names = readdirSync(from).filter(name => /^(Teacher|Student)App.*\.ips$/.test(name));
  } catch {
    // No crash yet on this Mac: the folder comes with the first.
  }
  const recent = names.filter(name => statSync(join(from, name)).mtimeMs > since);
  console.log(recent.length ? `${recent.length} crashed` : 'No crash');
  for (const name of recent.slice(0, 4)) console.log(`\n${name}\n${crashOf(readFileSync(join(from, name), 'utf8'))}`);
}
