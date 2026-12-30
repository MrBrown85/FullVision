#!/usr/bin/env node
/*
 * What a web app does that its Swift app does not yet: a list to check by hand, never a verdict.
 * (docs/plans/swift-teacher-app-plan.md, Stage 0; run first on the student page, Dec 19 2026.)
 *
 *   node scripts/feature-inventory.mjs --web s --swift ios/StudentApp --edge supabase/functions/student-submit
 *
 * Two signals, each read from the source, and nothing run:
 *   1. Routes. Every route the edge function serves (its *_ROUTES maps), each with the web files that ask for it
 *      and whether the Swift app names it. A route the web asks for and the app never names is a feature or a
 *      step the app lacks, or one it does another way.
 *   2. Words. Every label in Title Case the web page shows (a string of two or more capitalised words, as
 *      CLAUDE.md rule 9 has every label, heading, button and tab), with the web file it is in, and whether the
 *      Swift app has the same words. A label the app lacks is a button or a screen to look for.
 * The words miss what has no label and catch some that are not features; the routes miss what never reaches the
 * server. A person reads both lists and walks the web page in Demo Mode for the rest.
 *
 * Prints Markdown. --json prints the same as JSON.
 *
 * --teacher maps the teacher phone app instead (scripts/feature-inventory-teacher.mjs): its server calls, and its
 * screens with their labels and sentences, for the Swift teacher app; --swift then names that app's folder.
 * --desktop maps the old computer app (in a checkout from before it was deleted, Dec 29 2026)
 * and --react the rebuilt web app, page by page; --compare lists what one has and the
 * other lacks (the second half of that file).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((out, a, i, all) => {
    if (a.startsWith('--')) out.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
    return out;
  }, []),
);
const root = process.cwd();
if (args.teacher) {
  const { teacherInventory, teacherMarkdown } = await import('./feature-inventory-teacher.mjs');
  const inv = teacherInventory({ root, swift: typeof args.swift === 'string' ? args.swift : undefined });
  console.log(args.json ? JSON.stringify(inv, null, 2) : teacherMarkdown(inv));
} else if (args.desktop || args.react || args.compare) {
  const m = await import('./feature-inventory-teacher.mjs');
  const today = !args.react && m.desktopInventory({ root });
  const react = !args.desktop && m.reactInventory({ root });
  const out = args.compare ? m.compareInventories(today, react) : today || react;
  const words = () =>
    args.compare
      ? m.compareMarkdown(out)
      : m.appMarkdown(out, today ? "What today's desktop app does" : 'What the rebuilt web app does');
  console.log(args.json ? JSON.stringify(out, null, 2) : words());
} else studentInventory();

function studentInventory() {
  const webDir = args.web || 's';
  const swiftDir = args.swift || 'ios/StudentApp';
  const edgeDir = args.edge || 'supabase/functions/student-submit';

  function files(dir, ext) {
    const out = [];
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) out.push(...files(p, ext));
      else if (ext.some(e => name.endsWith(e)) && !name.endsWith('.d.ts')) out.push(p);
    }
    return out;
  }
  const read = p => readFileSync(p, 'utf8');
  // Comments out: a word or route named only in a comment is not something the page does.
  const code = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');

  /* 1. The edge function's routes: the keys of each `*_ROUTES` map. */
  const routes = new Set();
  for (const p of files(edgeDir, ['.ts'])) {
    for (const m of read(p).matchAll(/_ROUTES[^=]*=\s*\{([^}]*)\}/g)) {
      for (const k of m[1].matchAll(/'?([a-z][a-z-]*)'?\s*:\s*true/g)) routes.add(k[1]);
    }
  }

  const web = files(webDir, ['.ts']).map(p => ({ p: relative(root, p), src: code(read(p)) }));
  const swiftSrc = files(swiftDir, ['.swift'])
    .map(p => code(read(p)))
    .join('\n');

  const asked = [...routes].sort().map(route => {
    const quoted = new RegExp(`['"]${route}['"]|\\b${route.replace(/-/g, '\\-')}\\s*:\\s*1`);
    return {
      route,
      web: web.filter(f => quoted.test(f.src)).map(f => f.p),
      swift: new RegExp(`"${route}"`).test(swiftSrc),
    };
  });

  /* 2. The words: Title Case strings of two or more words, in quotes. */
  const SMALL = 'a|an|and|as|at|by|for|from|in|into|is|it|of|on|or|the|to|with|your|you|my';
  const title = new RegExp(`['"\`]((?:[A-Z][\\w’'.-]*)(?: (?:[A-Z][\\w’'.-]*|${SMALL}|\\d+))+)['"\`]`, 'g');
  const fold = s => s.toLowerCase().replace(/[’']/g, "'");
  const swiftFolded = fold(swiftSrc);
  const words = new Map();
  for (const f of web) {
    for (const m of f.src.matchAll(title)) {
      const w = m[1];
      if (w.split(' ').length < 2 || /^[A-Z][A-Z_]+$/.test(w)) continue;
      if (!words.has(w)) words.set(w, { words: w, web: new Set(), swift: swiftFolded.includes(fold(w)) });
      words.get(w).web.add(f.p);
    }
  }
  const said = [...words.values()].map(w => ({ ...w, web: [...w.web].sort() }));

  if (args.json) {
    console.log(JSON.stringify({ routes: asked, words: said }, null, 2));
  } else {
    const missingRoutes = asked.filter(r => r.web.length && !r.swift);
    const missingWords = said.filter(w => !w.swift);
    console.log(`# What ${webDir}/ does that ${swiftDir}/ may not\n`);
    console.log(
      `Read from the source by \`scripts/feature-inventory.mjs\`; a list to check by hand, never a verdict.\n`,
    );
    console.log(`## Routes the web asks for and the app never names (${missingRoutes.length} of ${asked.length})\n`);
    for (const r of missingRoutes) console.log(`- \`${r.route}\`: ${r.web.join(', ')}`);
    const unused = asked.filter(r => !r.web.length && !r.swift).map(r => '`' + r.route + '`');
    if (unused.length) console.log(`\nAsked by neither (the server's own, or a teacher's): ${unused.join(', ')}.`);
    console.log(`\n## Words the web shows and the app does not (${missingWords.length} of ${said.length})\n`);
    const byFile = new Map();
    for (const w of missingWords) {
      const f = w.web[0];
      if (!byFile.has(f)) byFile.set(f, []);
      byFile.get(f).push(w.words);
    }
    for (const [f, ws] of [...byFile].sort((a, b) => a[0].localeCompare(b[0]))) {
      console.log(`- \`${f}\`: ${ws.sort().join(' · ')}`);
    }
  }
}
