/*
 * The teacher side of scripts/feature-inventory.mjs: what the teacher phone app (teacher-mobile/) does, by screen,
 * for the Swift teacher app to match (docs/plans/swift-teacher-app-plan.md, Stage 0; Dec 19 2026).
 *
 *   node scripts/feature-inventory.mjs --teacher [--swift ios/TeacherApp] [--json]
 *
 * Read from the source, nothing run, so it sees what Demo Mode never draws (sign-in, storage, sync, a build flag):
 *   1. The page's files: teacher-mobile/entry.js and every file it imports, followed through their imports.
 *   2. Server calls. Every `public` function the database has (types/database.d.ts, generated) named in quotes in
 *      those files, and every storage bucket read or written; each with the function it is called in, and the phone
 *      files that reach that function by name, up to five calls away. Teachers have no edge function: every write is
 *      an RPC (CLAUDE.md, Stack).
 *   3. Screens. Each phone file under the screen it draws, with its Title Case labels, its plain sentences (hints,
 *      empty states, messages), the build flags it asks and whether it checks Demo Mode.
 *   4. The Swift side. Whether the teacher app (--swift, absent until it exists) names each call and has each label,
 *      and the students' app part (ios/StudentApp) each screen can start from.
 * A list to check by hand, never a verdict: a call reached through a stored callback, or a label built from pieces,
 * is missed; a call the phone's files load but never reach is listed apart.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { parseSync } from '@babel/core';

const read = p => readFileSync(p, 'utf8');
// Comments out, as scripts/feature-inventory.mjs takes them out.
const code = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
const html = src => src.replace(/<!--[\s\S]*?-->/g, '');

function swiftFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...swiftFiles(p));
    else if (name.endsWith('.swift')) out.push(p);
  }
  return out;
}

/* Which screen a phone file draws. First match wins; the tabs are Students, Observe, Grade and Bulletins
   (teacher-mobile/tab-bar.ts). tab-room.ts and tab-slide.ts are the frame's, not screens. */
export const SCREENS = [
  ['Sign In', /teacher-mobile\/index\.html$|shared\/sign-in\.ts$/],
  ['Settings', /teacher-mobile\/settings-sheet|shared\/app-badge-teacher/],
  [
    'Students',
    /teacher-mobile\/(tab-students|students-list|student-card|student-detail|card-stack)\.|shared\/photo-expiry/,
  ],
  ['Observe', /teacher-mobile\/(tab-observe|sweep|observe)\.|shared\/(obs-|data-observations)/],
  ['Grade: Mark Up', /teacher-mobile\/markup\.|shared\/markup-/],
  ['Grade: Recordings', /teacher-mobile\/grade-audio|shared\/audio-wave/],
  [
    'Grade: Writing',
    /teacher-mobile\/grade-(writing|kept)|teacher\/writing-(marks|comments)|shared\/(writing-|kept-file|data-writing-comments)/,
  ],
  ['Grade: Quizzes', /teacher-mobile\/grade-quiz|teacher\/quiz-results|shared\/(quiz-|grader-quiz)/],
  ['Grade: Groups', /teacher-mobile\/(grade-group|crit-own|team-phone)|teacher\/team-teacher/],
  ['Grade: Revisions and Take Back', /teacher-mobile\/(revision-sheet|grade-take-back)|shared\/data-take-back/],
  [
    'Grade',
    /teacher-mobile\/(tab-grade|grade-|level-sheet)|shared\/(grader|rubric-checks|rubric-scale|rubric-comments|points-typed|score-own-total|work-thumbs|work-wall)\./,
  ],
  ['Bulletins', /teacher-mobile\/(tab-bulletins|bulletins-)|shared\/data-bulletin|s\/(bulletins-|page-carousel)/],
  ['Add Work', /teacher-mobile\/(add-work|split-scan)|teacher\/add-work|shared\/add-work/],
  [
    'The Frame',
    /teacher-mobile\/(shell|tab-bar|tab-room|tab-slide|components|pull-refresh|pin-page|screen-keep|entry)/,
  ],
];
const screenOf = p => (SCREENS.find(([, re]) => re.test(p)) || ['Shared'])[0];

/* The students' app parts a phone file can start from, by its file name; paths under ios/. A part that is gone
   shows as gone, so this list cannot go stale unseen. "new" is anything with no part. */
export const REUSE = [
  [/index\.html|sign-in/, ['StudentApp/Server/SessionStore.swift (Keychain)', 'StudentApp/Model/Session.swift']],
  [
    /shell|tab-bar|components/,
    [
      'StudentApp/Design/Look.swift',
      'StudentApp/Design/Parts.swift',
      'StudentApp/Design/Controls.swift',
      'StudentApp/Screens/ClassHeader.swift',
    ],
  ],
  [
    /pull-refresh|screen-keep|pin-page|tab-room|tab-slide/,
    ["StudentApp/Design/Parts.swift (Apple's own refresh, tabs and paging)"],
  ],
  [/settings-sheet/, ['StudentApp/Screens/SettingsView.swift']],
  [/card-stack|student-card/, ['StudentApp/Design/Parts.swift']],
  [/student-detail|students-list/, ['StudentApp/Screens/LearningView.swift', 'StudentApp/Screens/FeedbackView.swift']],
  [
    /grade-photos|work-viewer|work-thumbs/,
    [
      'StudentApp/HandIn/MarkedPage.swift',
      'StudentApp/Screens/HandoutView.swift',
      'StudentApp/Screens/HandoutDocumentView.swift',
    ],
  ],
  [
    /markup/,
    ['StudentApp/HandIn/MarkedPage.swift', 'StudentApp/Model/Marking.swift (reads marks; drawing is new: PencilKit)'],
  ],
  [
    /grade-audio/,
    [
      'StudentApp/Recording/ListenView.swift',
      'StudentApp/Recording/Listening.swift',
      'StudentApp/Recording/Recorder.swift',
      'StudentApp/Recording/RecorderSheet.swift',
      'StudentApp/Recording/RecordingParts.swift',
    ],
  ],
  [
    /grade-writing|writing-marks/,
    ['StudentApp/HandIn/RichEditor.swift', 'StudentApp/Model/RichText.swift', 'StudentApp/Model/Writing.swift'],
  ],
  [/grade-kept/, ['StudentApp/HandIn/AloneFile.swift', 'StudentApp/HandIn/WordFile.swift']],
  [
    /grade-quiz|quiz-results|quiz-piece|grader-quiz/,
    [
      'StudentApp/Screens/QuizBackView.swift',
      'StudentApp/Screens/QuizQuestion.swift',
      'StudentApp/Model/Quizzes.swift',
      'StudentApp/Model/QuizRules.swift',
    ],
  ],
  [/grade-group|crit-own/, ['StudentApp/Screens/Whose.swift']],
  [/team-phone|team-teacher/, ['StudentApp/HandIn/TeamView.swift', 'StudentApp/Model/TeamWork.swift']],
  [/revision-sheet/, ['StudentApp/Screens/BeforeAfterView.swift']],
  [/level-sheet|tab-grade|grade-look|grade-reader|rubric/, ['StudentApp/Screens/RubricCards.swift']],
  [/bulletins|page-carousel/, ['StudentApp/Screens/BulletinsView.swift', 'StudentApp/Model/Bulletins.swift']],
  [
    /add-work|split-scan/,
    ["StudentApp/HandIn/PageCamera.swift (Apple's document camera)", 'StudentApp/Model/WorkPage.swift'],
  ],
  [/tab-observe|sweep|obs-/, ['StudentApp/Design/Parts.swift']],
];
/* What every screen stands on, not a file of its own. */
export const FOUNDATIONS = [
  [
    'The server calls as Swift types',
    'StudentAPI/Package.swift (the generated package pattern; OpenAPI from types/database.d.ts)',
  ],
  ['The offline queue', 'StudentApp/Server/Outbox.swift'],
  ['Kept while closed or offline', 'StudentApp/Model/LastPages.swift'],
  ['Demo Mode', 'StudentApp/Server/DemoServer.swift (made from shared/seed-data.js by a test)'],
  ['One place the app asks', 'StudentApp/Server/StudentServer.swift'],
];

function reuseFor(p, iosDir) {
  const base = p.split('/').pop();
  const hit = REUSE.find(([re]) => re.test(base));
  if (!hit) return ['new'];
  return hit[1].map(part => (existsSync(join(iosDir, part.split(' ')[0])) ? part : `${part} (gone)`));
}

/* 1. The page's files: the entry and its imports, followed. */
function pageFiles(root, entry) {
  const seen = new Set();
  const queue = [resolve(root, entry)];
  while (queue.length) {
    const p = queue.shift();
    if (seen.has(p) || !existsSync(p)) continue;
    seen.add(p);
    if (!/\.(m?js|tsx?)$/.test(p)) continue;
    const src = code(read(p));
    for (const m of src.matchAll(
      /(?:import|export)\s*(?:[^'"]*?\sfrom\s*)?['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g,
    )) {
      queue.push(resolve(dirname(p), m[1] || m[2]));
    }
  }
  return [...seen].map(p => relative(root, p)).sort();
}

/* 2a. The database's functions, from the generated types: the keys under public.Functions. */
function rpcNames(typesPath) {
  const lines = read(typesPath).split('\n');
  const start = lines.findIndex(
    (l, i) => /^\s*Functions: \{/.test(l) && lines.slice(0, i).some(x => /^\s*public: \{/.test(x)),
  );
  const names = new Set();
  if (start < 0) return names;
  const indent = lines[start].match(/^\s*/)[0].length + 2;
  for (const l of lines.slice(start + 1)) {
    const lead = l.match(/^\s*/)[0].length;
    if (lead < indent && l.trim()) break;
    const m = lead === indent && l.match(/^\s*([a-z_][a-z_0-9]*): /);
    if (m) names.add(m[1]);
  }
  return names;
}

/* Each `{` to its `}`, strings skipped, a template's `${}` counted. */
function braces(src) {
  const pairs = new Map();
  const stack = [];
  const modes = ['code'];
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const mode = modes[modes.length - 1];
    if (mode === "'" || mode === '"') {
      if (c === '\\') i++;
      else if (c === mode || c === '\n') modes.pop();
    } else if (mode === '`') {
      if (c === '\\') i++;
      else if (c === '`') modes.pop();
      else if (c === '$' && src[i + 1] === '{') {
        modes.push('code');
        stack.push([i + 1, true]);
        i++;
      }
    } else if (c === "'" || c === '"' || c === '`') modes.push(c);
    else if (c === '{') stack.push([i, false]);
    else if (c === '}') {
      const open = stack.pop();
      if (!open) continue;
      pairs.set(open[0], i);
      if (open[1]) modes.pop();
    }
  }
  return pairs;
}

const NOT_NAMES = new Set('if for while switch catch function return typeof new else do with'.split(' '));
// Too common to follow by name: a call to one of these is not a call to this one.
const GENERIC = new Set(
  'init load save render open close send run start stop flush get set add remove update refresh then call done apply fetch read write draw show hide go next back push reset clear wire bind handle toString'.split(
    ' ',
  ),
);
const DECL = [
  /\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/g,
  /([A-Za-z_$][\w$]*)\s*[:=]\s*(?:async\s+)?function\b/g,
  /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\([^()]*\)[^={};]*=>/g,
  /([A-Za-z_$][\w$]*)\s*:\s*(?:async\s*)?\([^()]*\)[^={};]*=>/g,
  /^\s*(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^()]*\)\s*(?::[^{;]*)?\{/gm,
];
function declarations(src) {
  const pairs = braces(src);
  const out = [];
  for (const re of DECL) {
    for (const m of src.matchAll(re)) {
      const name = m[1];
      if (NOT_NAMES.has(name)) continue;
      // The body's brace comes after the parameters, which can hold braces of their own (`opts?: { force?: boolean }`).
      let after = m.index + m[0].length;
      const paren = src.lastIndexOf('(', after) >= m.index ? src.lastIndexOf('(', after) : src.indexOf('(', after);
      if (paren >= 0 && src[after - 1] !== '{') {
        let depth = 0;
        let i = paren;
        for (; i < src.length; i++) {
          if (src[i] === '(') depth++;
          else if (src[i] === ')' && --depth === 0) break;
        }
        after = Math.max(after, i + 1);
      }
      // A return type can hold braces too (`): Promise<{ seen: string[] }> {`): a brace whose pair is followed by more
      // type (`>`, `|`, `&`, `[` or another `{`) is the type's, and the body's is the next one.
      let open = src[after - 1] === '{' ? after - 1 : src.indexOf('{', after);
      for (let tries = 0; open >= 0 && tries < 4 && /:/.test(src.slice(after, open)); tries++) {
        const end = pairs.get(open);
        if (end === undefined || !/^\s*[>|&[{]/.test(src.slice(end + 1, end + 40))) break;
        open = src.indexOf('{', end + 1);
      }
      const close = pairs.get(open);
      if (open < 0 || close === undefined || open - after > 200) continue;
      out.push({ name, from: m.index, at: m.index + m[0].indexOf(name), to: close });
    }
  }
  return out;
}
/* 3. Words. Title Case labels in quotes (two words or more) or between tags (one or more), and plain sentences. */
const SMALL = 'a|an|and|as|at|by|for|from|in|into|is|it|of|on|or|the|to|with|your|you|my|this|that|per|no|not';
const WORD = `[A-Z][\\w’'.&+-]*`;
// A label may start with + (+ Observe) and end with ? ! or … (Write Instead…).
const TITLE = new RegExp(`^(?:\\+ )?${WORD}(?: (?:${WORD}|${SMALL}|\\d+[\\w]*))*[?!…]?$`);
const looksLikeCode = s => /[=;{}()<>_\\|]|\$\{|^[A-Z_]+$|\.(ts|js|css|html)\b|'\s*\+|\+\s*'/.test(s);
function wordsIn(src) {
  const labels = new Set();
  const sentences = new Set();
  const take = (s, quoted) => {
    s = s
      .replace(/&nbsp;|&#8203;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&rsquo;/g, '’')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s || looksLikeCode(s) || !/^(?:\+ )?[A-Z]/.test(s)) return;
    const n = s.split(' ').length;
    if (TITLE.test(s) && !/[.,:]$/.test(s) && (n >= 2 || !quoted) && n <= 8) labels.add(s);
    else if (n >= 3 && /[a-z]/.test(s) && (/[.?!…]$/.test(s) || /^(No|Nothing|None) /.test(s))) sentences.add(s);
    // Between tags, a plain phrase needs no full stop (Skip to content).
    else if (!quoted && n >= 2 && / [a-z]/.test(s)) sentences.add(s);
  };
  for (const m of src.matchAll(/'([^'\n\\]{3,800})'|"([^"\n\\]{3,800})"|`([^`\\]{3,2000})`/g)) {
    const s = m[1] || m[2] || m[3];
    // Markup: the text between its tags, as on screen ('</svg>All Seen').
    if (s.includes('<') || s.includes('${')) for (const piece of s.split(/<[^>]*>|\$\{[^}]*\}/)) take(piece, false);
    else take(s, true);
  }
  // What a screen reader or a tooltip says, and a field's hint: aria-label="Sync Status", title="All changes saved".
  for (const m of src.matchAll(/\b(?:aria-label|title|placeholder|alt)=\\?"([^"\\<>$]{3,120})\\?"/g)) take(m[1], false);
  // Between a tag's > and the next tag's <: not an arrow's > (=>) or a type's < (Promise<void>).
  for (const m of src.matchAll(/(?<![=-])>([^<>`'"]{2,200})<(?=[a-z/!])/g)) {
    // Text between tags can be split by a quote that closes a string around a variable: take each piece.
    for (const piece of m[1].split(/\$\{[^}]*\}/)) take(piece, false);
  }
  return { labels: [...labels].sort(), sentences: [...sentences].sort() };
}

export function teacherInventory({
  root = process.cwd(),
  web = 'teacher-mobile',
  entry = 'teacher-mobile/entry.js',
  types = 'types/database.d.ts',
  swift = 'ios/TeacherApp',
  ios = 'ios',
} = {}) {
  const pageList = pageFiles(root, entry);
  const extraHtml = existsSync(join(root, web))
    ? readdirSync(join(root, web))
        .filter(n => n.endsWith('.html'))
        .map(n => join(web, n))
    : [];
  const all = [...new Set([...pageList, ...extraHtml])].map(p => ({
    p,
    src: p.endsWith('.html') ? html(read(join(root, p))) : code(read(join(root, p))),
  }));
  const isPhone = p => p.startsWith(web + '/') || (p.startsWith('teacher/') && pageList.includes(p));
  const phone = all.filter(f => isPhone(f.p));
  // The phone reads and saves through data-api/, so a call one of its files makes there is one the phone reaches.
  const asking = all.filter(f => isPhone(f.p) || f.p.startsWith('data-api/'));
  const below = all.filter(f => !isPhone(f.p));
  const declsOf = new Map(all.map(f => [f.p, declarations(f.src)]));
  const srcOf = new Map(all.map(f => [f.p, f.src]));
  // A name is followed only if one or two functions have it: `answer` or `change`, declared all over, would lead
  // everywhere. Short names, the common verbs and event handlers are never followed.
  const declared = new Map();
  for (const ds of declsOf.values()) for (const d of ds) declared.set(d.name, (declared.get(d.name) || 0) + 1);
  // One plain word (replay, answer, disconnect) is also a method of something else: only names made of two words
  // or more (saveMarkup, _fbRevisions) are followed on their own; a plain word goes by its file's Owner.
  const followable = name =>
    name.length > 4 &&
    /.[A-Z_]/.test(name) &&
    !GENERIC.has(name) &&
    !/^on[A-Z]/.test(name) &&
    (declared.get(name) || 0) <= 2;

  const swiftSrc = swiftFiles(join(root, swift))
    .map(p => code(read(p)))
    .join('\n');
  const fold = s => s.toLowerCase().replace(/[’']/g, "'");
  const swiftFolded = fold(swiftSrc);

  /* Who reaches a function by name: phone files, each with the shortest chain of names. A step is a function to
     look for: by its own name when few functions have it, else as Owner.name, Owner being what its file puts on
     window or exports (TeamRequestsLive.answer). A file with a function of the same name of its own calls that one. */
  const esc = n => n.replace(/\$/g, '\\$');
  const ownersOf = new Map(
    all.map(f => [
      f.p,
      [
        ...new Set(
          [...f.src.matchAll(/(?:^|\n)\s*(?:window\.|(?:export\s+)?(?:const|var|let)\s+)([A-Z][\w$]+)\s*=/g)]
            .map(m => m[1])
            .filter(n => /[a-z]/.test(n)), // a constant (BULLETIN_BUCKET) owns no functions
        ),
      ],
    ]),
  );
  const declares = (p, name) => declsOf.get(p).some(d => d.name === name);
  // A step's pattern in one file. A two-word name: any mention but its own declaration (it may be passed as a value,
  // `upload: _workUploadFile`). Owner.name: so written anywhere, also as FooLive's Foo (a Live or Demo half behind
  // one name: RecordingDataLive.saveComments is reached as RecordingData.saveComments), and a bare call in its own file.
  function stepsAt(f, at) {
    const around = declsOf
      .get(f.p)
      .filter(d => d.from <= at && at <= d.to)
      .sort((a, b) => a.to - a.from - (b.to - b.from));
    for (const d of around) {
      if (followable(d.name)) {
        const re = new RegExp(`(?<![\\w$])${esc(d.name)}\\b`, 'g');
        return [{ label: d.name, name: d.name, file: f.p, reFor: () => re }];
      }
      const owners = ownersOf.get(f.p);
      if (owners.length && !/^on[A-Z]/.test(d.name)) {
        const names = [...new Set(owners.flatMap(o => [o, o.replace(/(Live|Demo)$/, '')]))].map(esc).join('|');
        const away = new RegExp(`\\b(?:${names})\\s*\\.\\s*${esc(d.name)}\\s*\\(`, 'g');
        const home = new RegExp(`${away.source}|(?<![\\w$.])${esc(d.name)}\\s*\\(`, 'g');
        // A file that names the Owner may call it through a getter: `live().answer(`, `live()!.refresh!(`.
        const named = new RegExp(`\\b(?:${names})\\b`);
        const viaGetter = new RegExp(`${away.source}|\\)\\s*!?\\s*\\.\\s*${esc(d.name)}\\s*!?\\s*\\(`, 'g');
        // ...or through a short name for it: `const V = W.StudentBulletinsView;` then `V.render(`.
        const byFile = p => {
          if (p === f.p) return home;
          const src = srcOf.get(p);
          if (!named.test(src)) return away;
          const aliases = [
            ...src.matchAll(
              new RegExp(`(?:const|var|let)\\s+([A-Za-z_$][\\w$]*)\\s*=\\s*(?:[\\w$]+\\.)?(?:${names})\\b`, 'g'),
            ),
          ].map(m => esc(m[1]));
          if (!aliases.length) return viaGetter;
          return new RegExp(`${viaGetter.source}|\\b(?:${aliases.join('|')})\\s*\\.\\s*${esc(d.name)}\\s*\\(`, 'g');
        };
        return [{ label: `${owners[0]}.${d.name}`, name: null, file: f.p, reFor: byFile }];
      }
    }
    return [];
  }
  // Where a step is mentioned in a file, its own declarations left out; none when the file has its own of that name.
  function placesOf(f, step) {
    if (f.p !== step.file && step.name && declares(f.p, step.name)) return [];
    const own = new Set(declsOf.get(f.p).map(d => d.at));
    const re = step.reFor(f.p);
    re.lastIndex = 0;
    return [...f.src.matchAll(re)].map(m => m.index).filter(i => !own.has(i));
  }
  const reachCache = new Map();
  function reachers(starts) {
    const key = starts.map(s => s.label + s.file).join('|');
    if (reachCache.has(key)) return reachCache.get(key);
    const found = new Map();
    const seen = new Set(starts.map(s => s.label));
    let frontier = starts.map(s => [s]);
    for (let hop = 0; hop < 5 && frontier.length; hop++) {
      const next = [];
      for (const chain of frontier) {
        const step = chain[chain.length - 1];
        for (const f of asking) {
          if (!found.has(f.p) && placesOf(f, step).length)
            found.set(
              f.p,
              chain.map(s => s.label),
            );
        }
        for (const f of below) {
          for (const at of placesOf(f, step)) {
            for (const s of stepsAt(f, at)) {
              if (seen.has(s.label)) continue;
              seen.add(s.label);
              next.push([...chain, s]);
            }
          }
        }
      }
      frontier = next;
    }
    reachCache.set(key, found);
    return found;
  }

  /* 2b. Calls: RPCs named in quotes, and storage buckets. */
  const rpcs = rpcNames(join(root, types));
  const calls = new Map();
  const addCall = (key, kind, f, at) => {
    if (!calls.has(key)) calls.set(key, { call: key, kind, sites: [], phone: new Map(), swift: false });
    const c = calls.get(key);
    const steps = isPhone(f.p) ? [] : stepsAt(f, at);
    c.sites.push({ file: f.p, fn: steps.length ? steps.map(s => s.label).join(' or ') : null });
    if (isPhone(f.p)) c.phone.set(f.p, []);
    else if (steps.length) for (const [p, chain] of reachers(steps)) if (!c.phone.has(p)) c.phone.set(p, chain);
  };
  for (const f of all) {
    for (const m of f.src.matchAll(/['"]([a-z_][a-z_0-9]+)['"]/g)) if (rpcs.has(m[1])) addCall(m[1], 'rpc', f, m.index);
    for (const m of f.src.matchAll(/storage!?\??\.from\(\s*([^)]+?)\s*\)\s*\.\s*([a-zA-Z]+)/g)) {
      let bucket = m[1].replace(/^['"]|['"]$/g, '');
      if (/^[A-Za-z_$][\w$]*$/.test(m[1])) {
        const def = all
          .map(g => g.src.match(new RegExp(`(?:const|var|let)\\s+${m[1]}\\s*(?::[^=]*)?=\\s*['"]([^'"]+)['"]`)))
          .find(Boolean);
        bucket = def ? def[1] : m[1];
      }
      addCall(`storage ${bucket}: ${m[2]}`, 'storage', f, m.index);
    }
  }
  const callList = [...calls.values()]
    .map(c => ({
      call: c.call,
      kind: c.kind,
      sites: [...new Map(c.sites.map(s => [s.file + s.fn, s])).values()],
      phone: [...c.phone]
        .map(([file, chain]) => ({ file, screen: screenOf(file), via: chain }))
        .sort((a, b) => a.file.localeCompare(b.file)),
      swift: c.kind === 'rpc' ? new RegExp(`"${c.call}"`).test(swiftSrc) : false,
    }))
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.call.localeCompare(b.call));

  /* 3. Screens: each phone file, and the shared files the phone's own files import by name... */
  const named = new Set();
  for (const f of phone)
    for (const m of f.src.matchAll(/from\s*['"](\.\.\/shared\/[^'"]+)['"]/g))
      named.add(relative(root, resolve(root, f.p, '..', m[1])));
  // ...and the files that draw markup for the phone through their Owner (AppBadgeTeacher.row, StudentBulletinsView).
  const phoneSrc = phone.map(f => f.src).join('\n');
  for (const f of below) {
    if (!/['"`]<[a-z]/.test(f.src)) continue;
    if (ownersOf.get(f.p).some(o => new RegExp(`\\b${esc(o)}\\b`).test(phoneSrc))) named.add(f.p);
  }
  const drawn = all.filter(f => isPhone(f.p) || named.has(f.p));
  const files = drawn.map(f => {
    const w = wordsIn(f.src);
    return {
      file: f.p,
      screen: screenOf(f.p),
      flags: [
        ...new Set(
          [...f.src.matchAll(/\b(?:BuildFlags|[Ff]lags|BF)\s*!?\??\.on\(\s*['"]([a-zA-Z]+)['"]/g)].map(m => m[1]),
        ),
      ].sort(),
      demo: /isDemoMode|isDemo\b/.test(f.src),
      calls: callList.filter(c => c.phone.some(u => u.file === f.p)).map(c => c.call),
      reuse: reuseFor(f.p, join(root, ios)),
      labels: w.labels.map(s => ({ words: s, swift: swiftFolded.includes(fold(s)) })),
      sentences: w.sentences.map(s => ({ words: s, swift: swiftFolded.includes(fold(s)) })),
    };
  });
  const screens = [...SCREENS.map(([s]) => s), 'Shared']
    .map(screen => ({ screen, files: files.filter(f => f.screen === screen) }))
    .filter(s => s.files.length);
  return {
    swift: { dir: swift, exists: swiftSrc.length > 0 },
    pageFiles: pageList.length,
    calls: callList,
    screens,
    foundations: FOUNDATIONS.map(([what, part]) => ({
      what,
      part: existsSync(join(root, ios, part.split(' ')[0])) ? part : `${part} (gone)`,
    })),
  };
}

export function teacherMarkdown(inv) {
  const out = [];
  const say = s => out.push(s);
  const to = inv.swift.exists ? `${inv.swift.dir}/` : `${inv.swift.dir}/ (not built yet: every line is still to do)`;
  say(`# What teacher-mobile/ does that ${to} may not\n`);
  say(
    `Read from the source by \`scripts/feature-inventory.mjs --teacher\` (${inv.pageFiles} files the page loads); a list to check by hand, never a verdict.\n`,
  );
  const reached = inv.calls.filter(c => c.phone.length);
  const loaded = inv.calls.filter(c => !c.phone.length);
  say(`## Server calls the phone reaches (${reached.length}; the app names ${reached.filter(c => c.swift).length})\n`);
  for (const c of reached) {
    const where = [...new Set(c.sites.map(s => s.file + (s.fn ? ` ${s.fn}` : '')))].join('; ');
    const screens = [...new Set(c.phone.map(u => u.screen))].join(', ');
    const how = c.phone
      .slice(0, 4)
      .map(u => `${u.file.split('/').pop()}${u.via.length ? ' ← ' + [...u.via].reverse().join(' ← ') : ''}`);
    say(
      `- ${c.swift ? '[x]' : '[ ]'} \`${c.call}\` (${screens}): ${where}. From ${how.join('; ')}${c.phone.length > 4 ? `; and ${c.phone.length - 4} more` : ''}`,
    );
  }
  say(`\n## Loaded with the page, reached from no phone file by name (${loaded.length})\n`);
  say(
    'Run by the page itself (class loading, sync, sign-in, the outbox) or only by the desktop. Check each by hand.\n',
  );
  for (const c of loaded)
    say(`- \`${c.call}\`: ${[...new Set(c.sites.map(s => s.file + (s.fn ? ` ${s.fn}` : '')))].join('; ')}`);
  say('\n## What every screen stands on\n');
  for (const f of inv.foundations) say(`- ${f.what}: ${f.part}`);
  for (const s of inv.screens) {
    say(`\n## ${s.screen}\n`);
    for (const f of s.files) {
      const tags = [f.flags.length ? `flags ${f.flags.join(', ')}` : '', f.demo ? 'checks Demo Mode' : '']
        .filter(Boolean)
        .join('; ');
      say(`### \`${f.file}\`${tags ? ` (${tags})` : ''}\n`);
      say(`- Reuse: ${f.reuse.join('; ')}`);
      if (f.calls.length) say(`- Calls: ${f.calls.map(c => '`' + c + '`').join(', ')}`);
      const ls = f.labels.filter(l => !l.swift).map(l => l.words);
      const ss = f.sentences.filter(l => !l.swift).map(l => l.words);
      if (ls.length) say(`- Labels: ${ls.join(' · ')}`);
      if (ss.length) say(`- Sentences: ${ss.map(x => `“${x}”`).join(' ')}`);
      say('');
    }
  }
  return out.join('\n');
}

/*
 * Today's desktop app beside the rebuilt web app, page by page (Dec 24 2026).
 *
 *   node scripts/feature-inventory.mjs --desktop [--json]    today's: teacher/app.html, and login.html for signing in
 *   node scripts/feature-inventory.mjs --react [--json]      the rebuilt one: app/main.tsx
 *   node scripts/feature-inventory.mjs --compare [--json]    what one has and the other lacks
 *
 * The rebuilt pages keep most of their words in a table (features/<page>/model/labels.ts), build others from pieces in
 * a template, and split a sentence across JSX lines, so both apps are parsed here rather than searched. A value put
 * into words is written {}: "{} Missing". Functions are followed by name from each page's own files, up to eight away,
 * and not into another page's files.
 */

/** The page a file draws. First match wins; both apps use these names. What fits none is Shared, and is compared with the
    whole of the other app. */
export const PAGES = [
  ['Sign In', /^login\.html$|^shared\/(sign-in|login-)|^app\/sign-in\//],
  ['Class Results', /^teacher\/class-results|^features\/class-results\//],
  [
    'Add Work',
    /^teacher\/(add-work|scan-labels)|^shared\/(add-work|scan-label)|^features\/add-work\/|^app\/(AddWork|handedFiles)/,
  ],
  ['Quizzes', /^teacher\/quiz-|^shared\/(quiz-|grader-quiz|data-quiz)|^features\/quizzes\/|^app\/(Quizzes|useQuiz)/],
  [
    'Grader',
    /^teacher\/(assign-(grader|revisions|rubric-grading|comment-popover)|grader-|markup|writing-|crit-|held-score|take-back)|^shared\/(grader\.|markup-|writing-|work-viewer|work-thumbs|audio-wave|kept-file|recording-)|^features\/grader\/|^app\/(GraderOver|useGrading)/,
  ],
  [
    'New Assessment and Rubrics',
    /^teacher\/(assign-(form|crud|draft|past|blank-rubric|rubric|copy-class|competency-picker|inputs)|assessment-|factor-field|rubric-)|^features\/(new-assessment|rubric-)|^app\/(NewAssessment|useRubricBank|usePrintRubrics|leftForm|SavedMessage)/,
  ],
  [
    'Assignments',
    /^teacher\/(assign-|page-assignments|add-from-class|card-menu|expand-motion|team-)|^features\/(assignments|work-groups)\/|^app\/Assignments/,
  ],
  [
    'Gradebook',
    /^teacher\/(gradebook|page-gradebook|grades-print|student-outlook)|^shared\/(cell-copy|blank-cells|student-card)|^features\/(gradebook|grades-print)\/|^app\/(Gradebook|justMade)/,
  ],
  [
    'Class Settings',
    /^teacher\/(cm-|dash-class-manager|grading-setup|student-cards|student-page-students|qr-slips|card-show|calc-scale|question-cards)|^features\/class-settings\/|^app\/ClassSettings/,
  ],
  ['Dashboard', /^teacher\/(dash-|page-dashboard)|^features\/dashboard\/|^app\/Dashboard/],
  [
    'Observations',
    /^teacher\/(obs-|page-observations|page-starters)|^shared\/obs-|^features\/observations\/|^app\/(Observations|Starters|LastObserved|useLastObserved|useNoteCards)/,
  ],
  ['Bulletins', /^teacher\/(bulletin|page-bulletins)|^shared\/bulletin|^features\/bulletins\/|^app\/Bulletins/],
  [
    'Student',
    /^teacher\/(student-(comps|edit|evidence|groups|overrides|overview)|page-student|learner-profile|competency-evidence|view-as-student|preview-|work-rubric-card)|^shared\/(work-wall|work-glance|student-view|student-voice|preview-)|^features\/(student|work-wall)\/|^app\/(Student|useStudentWays|useWorkWall)/,
  ],
  [
    'Print Reports',
    /^teacher\/(report-(one|print|preview|sheets|issues|legend|blocks|feedback|student-page|toolbar)|grade-report|print-|drafts-before-print|page-reports)|^shared\/(report-(one|sheets|issue|legend|blocks|student-page)|grade-report)|^features\/(print-reports|report)\/|^app\/(PrintTab|printList|useReport\b|useReportBeside)/,
  ],
  [
    'Write Comments',
    /^teacher\/report-|^shared\/(report-(response|qn-)|comment-(bank-(engine|habits|families)|lint|personal|realiser|today))|^features\/reporting\/|^app\/(Reporting|useCommentRoster)/,
  ],
  ['Settings', /^teacher\/export-all|^shared\/(all-my-data|app-badge-teacher)|^features\/settings\/|^app\/Settings/],
  ['The Frame', /^teacher\/|^features\/help\/|^app\/|^ui\/|^shared\/(app-old|session-calls|data-sync-status)/],
];
const pageOf = p => (PAGES.find(([, re]) => re.test(p)) || ['Shared'])[0];

// Sample data and word banks: not words of the app's own.
const DATA_FILES =
  /seed-|curriculum_data|\/bank-|comment-bank\.js|questionnaire-templates|reporting-term-presets|\/questionnaires\.ts|constants-/;

function parse(p, src) {
  return parseSync(src, {
    configFile: false,
    babelrc: false,
    filename: p,
    parserOpts: { plugins: /\.tsx$/.test(p) ? ['typescript', 'jsx'] : ['typescript'], errorRecovery: true },
  }).program;
}

const SPOKEN_ATTRS = /^(aria-label|aria-description|title|placeholder|alt|data-tip|data-label)$/;
const MUTE_JSX = /^(className|class|type|id|key|role|href|src|name|htmlFor|data-.*|style|rel|target|d|viewBox)$/;
const ENTITIES = {
  nbsp: ' ',
  amp: '&',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  times: '×',
  lt: '<',
  gt: '>',
  quot: '"',
  ndash: '–',
  mdash: '—',
  middot: '·',
};
const tidy = s =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/g, (all, n) => ENTITIES[n] || all)
    .replace(/[\u200b\u2060]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** A phrase as shown, or null when it is code. `shown` is true where only words go: between tags, in a label's place. */
export function phrase(raw, shown) {
  const s = tidy(raw).replace(/^(\{\}[\s·,:)–-]*)+(?=\{\})/, '');
  const bare = s.replace(/\{\}/g, ' ').trim();
  if (!/[A-Za-z]{2}/.test(bare)) return null;
  if (/[;=<>\\|_]|^[#./@]|\.(ts|js|css|html|svg|png|json)\b|^https?:|\b(function|return|const)\b.*[({]/.test(bare))
    return null;
  // Names of classes, a call in a style, a name in the code.
  if (/^[a-z0-9 -]*-[a-z0-9 -]*$/.test(bare) && !/ - /.test(bare) && !s.includes('{}')) return null;
  if (/\w\($/.test(bare) || /\b[a-zA-Z-]+\([^)]*\)/.test(s) || /^([A-Z][a-z]+){2,}$/.test(bare)) return null;
  const words = bare.split(/\s+/);
  if (/^[a-z-]+$/.test(bare) && !shown) return null;
  if (/^[a-z][a-zA-Z]*$/.test(bare) && !(shown && words.length > 1)) return null;
  if (words.length === 1) return /^[A-Z0-9+(“][\w’'&+/().,-]*[?!…:.]?$/.test(bare) && shown ? s : null;
  // A list of class names, or a selector.
  if (!shown && !/[A-Z]/.test(bare) && (words.some(w => /-/.test(w)) || !/[.?!…]$/.test(bare)) && !s.includes('{}'))
    return null;
  if (!/[A-Z]/.test(bare) && !shown && words.length < 3) return null;
  if (
    /^[MmLl]?[\d\s.,-]+$/.test(bare) ||
    /\b\d+(px|ms|em|rem|vh)\b/.test(bare) ||
    /\b(rgba?|var|translate|calc)\(/.test(bare)
  )
    return null;
  return s;
}
/** The words in a piece of markup: between its tags, and in the attributes that are read out or shown. */
function inMarkup(s) {
  const out = [];
  for (const m of s.matchAll(/([\w-]+)=(["'])([^"'<>]*?)\2/g)) if (SPOKEN_ATTRS.test(m[1])) out.push(m[3]);
  // A piece that starts inside a tag, or ends in one.
  const text = s.replace(/^[^<>]*?(["'\w])\s*\/?>/, '<$1>').replace(/<[^<>]*$/, '');
  out.push(...text.replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, '<x>').split(/<[^<>]*>/));
  return out;
}

/** One file as functions: what each names, calls and says. */
function readFile(p, src, rpcs) {
  const nodes = [];
  const imports = new Map();
  const owners = new Set();
  const quoted = new Set();
  const make = (name, isTop, at) => {
    const n = {
      p,
      name,
      isTop,
      refs: [],
      calls: [],
      words: [],
      span: at && (!isTop || at.type === 'FunctionDeclaration') ? [at.start, at.end] : null,
    };
    nodes.push(n);
    return n;
  };
  const top = make('<file>', true);
  const say = (at, raw, shown, line) => {
    const s = phrase(raw, shown);
    if (s && !at.words.some(w => w.words === s)) at.words.push({ words: s, line });
  };
  if (p.endsWith('.html')) {
    const body = html(src).replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, '');
    for (const w of inMarkup(body)) say(top, w, true, 0);
    return { p, nodes, imports, owners, quoted };
  }
  const isFn = n => n && /^(FunctionExpression|ArrowFunctionExpression|ObjectMethod|ClassMethod)$/.test(n.type);
  const keyName = k => (k ? k.name || k.value : '');
  const joined = n => {
    if (n.type === 'StringLiteral') return n.value;
    if (n.type === 'TemplateLiteral')
      return n.quasis.map((q, i) => (i ? '{}' : '') + (q.value.cooked ?? q.value.raw)).join('');
    if (n.type === 'BinaryExpression' && n.operator === '+') return joined(n.left) + joined(n.right);
    if (/^TS(As|NonNull|Satisfies)Expression$/.test(n.type) || n.type === 'ParenthesizedExpression')
      return joined(n.expression);
    return '{}';
  };
  // The expressions inside a joined string, for what they name and say themselves.
  const inside = (n, at, ctx) => {
    if (n.type === 'StringLiteral') return;
    if (n.type === 'TemplateLiteral') n.expressions.forEach(e => walk(e, at, ctx));
    else if (n.type === 'BinaryExpression' && n.operator === '+') (inside(n.left, at, ctx), inside(n.right, at, ctx));
    else walk(n, at, ctx);
  };
  const text = (s, at, line, shown) => {
    if (/<\/?[a-z][^>]*|^[^<]*\/?>[^<]*/i.test(s) && /[<>]/.test(s) && !/=>/.test(s))
      for (const w of inMarkup(s)) say(at, w, true, line);
    else say(at, s, shown, line);
  };
  const LABELLED =
    /label|title|text|word|name|tip|hint|heading|head|note|body|message|placeholder|say|said|empty|action|ok|cancel|confirm|undo/i;
  function walk(n, at, ctx = {}) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(x => walk(x, at, ctx));
    if (!n.type) return;
    const line = n.loc?.start.line ?? 0;
    switch (n.type) {
      case 'TSAsExpression':
      case 'TSNonNullExpression':
      case 'TSSatisfiesExpression':
      case 'TSTypeAssertion':
        return walk(n.expression, at, ctx);
      case 'ImportDeclaration': {
        for (const s of n.specifiers)
          imports.set(s.local.name, { from: n.source.value, name: s.imported ? keyName(s.imported) : '*' });
        return;
      }
      case 'ExportNamedDeclaration':
        if (n.source)
          for (const s of n.specifiers)
            imports.set(keyName(s.exported), { from: n.source.value, name: keyName(s.local) });
        return walk(n.declaration, at, ctx);
      case 'FunctionDeclaration': {
        const f = make(n.id?.name || 'default', at === top, n);
        if (!n.id) at.refs.push({ node: f });
        else if (at === top) owners.add(n.id.name);
        walk(n.params, f);
        return walk(n.body, f);
      }
      case 'VariableDeclarator': {
        const names =
          n.id.type === 'Identifier'
            ? [n.id.name]
            : (n.id.properties || []).map(x => keyName(x.value?.left || x.value)).filter(Boolean);
        if (at === top || (isFn(n.init) && n.id.type === 'Identifier')) {
          const f = make(names[0] || '?', at === top, n);
          f.also = names.slice(1);
          if (at === top) names.forEach(x => owners.add(x));
          return walk(n.init, f, { isOwner: at === top });
        }
        walk(n.id, at, ctx);
        return walk(n.init, at, { key: names[0] });
      }
      case 'AssignmentExpression': {
        const name = n.left.type === 'MemberExpression' ? keyName(n.left.property) : n.left.name;
        const isWindow = n.left.type === 'MemberExpression' && /^(window|W|globalThis)$/.test(n.left.object.name || '');
        if (isWindow && at === top) owners.add(name);
        if (isFn(n.right) || (isWindow && at === top && n.right.type !== 'Identifier')) {
          const f = make(name, at === top, n);
          if (at !== top) at.refs.push({ node: f });
          return walk(n.right, f, { isOwner: at === top });
        }
        walk(n.left, at, ctx);
        return walk(n.right, at, { key: name });
      }
      case 'ObjectMethod':
      case 'ClassMethod':
      case 'ObjectProperty':
      case 'ClassProperty': {
        const name = keyName(n.key);
        if (n.computed) walk(n.key, at, ctx);
        const fn = isFn(n) ? n : isFn(n.value) ? n.value : null;
        if (!fn) return walk(n.value, at, { key: name });
        const f = make(name, false, n);
        if (!ctx.isOwner) at.refs.push({ node: f });
        walk(fn.params, f);
        return walk(fn.body, f);
      }
      case 'CallExpression':
      case 'NewExpression':
      case 'OptionalCallExpression': {
        const c = n.callee;
        const called = c.name || keyName(c.property);
        // What a program says to its owner, not on screen.
        if (/^(console|Sentry)$/.test(c.object?.name || '') || (n.type === 'NewExpression' && /Error$/.test(called)))
          return;
        if (
          /^(querySelector(All)?|closest|matches|getElementById|addEventListener|createElement|getItem|setItem|removeItem|reportError)$/.test(
            called,
          )
        )
          return (
            walk(
              n.arguments.filter(a => !/Literal$/.test(a.type)),
              at,
            ),
            walk(c, at)
          );
        if (
          c.type?.endsWith('MemberExpression') &&
          c.object.type?.endsWith('CallExpression') &&
          keyName(c.object.callee.property) === 'from'
        ) {
          const inner = src.slice(c.object.start, c.object.end);
          const a = c.object.arguments[0];
          if (/storage/.test(inner) && a) at.calls.push({ storage: a.value || a.name || 'bucket', does: called });
        }
        if (called === 'invoke' && n.arguments[0]?.value) at.calls.push({ call: `edge ${n.arguments[0].value}` });
        // A module made by a function called at once: its inner functions are the module's.
        if (isFn(c) || (c.type === 'ParenthesizedExpression' && isFn(c.expression))) {
          walk((c.expression || c).body, at, { isOwner: ctx.isOwner });
          return walk(n.arguments, at);
        }
        walk(c, at);
        return walk(n.arguments, at, {
          shown: /^(show|toast|say|confirm|announce|tell|row|btn|button|item|label|chip)/i.test(called),
        });
      }
      case 'ReturnStatement':
        return walk(n.argument, at, {
          ...ctx,
          key: ctx.key || (/[Ll]abel|[Ww]ord|[Nn]ame|[Tt]itle|[Tt]ext/.test(at.name) ? at.name : ''),
        });
      case 'BlockStatement':
        return walk(n.body, at, ctx);
      case 'StringLiteral': {
        if (/^[A-Z]/.test(n.value) && n.value.length < 40) quoted.add(n.value);
        if (rpcs.has(n.value)) at.calls.push({ call: n.value });
        if (/^\/(teacher|shared)\/[\w-]+\.(ts|js)$/.test(n.value)) return;
        return text(n.value, at, line, ctx.shown || LABELLED.test(ctx.key || '') || ctx.key === ctx.table);
      }
      case 'TemplateLiteral':
        text(joined(n), at, line, ctx.shown || LABELLED.test(ctx.key || ''));
        return inside(n, at, {});
      case 'BinaryExpression':
        if (n.operator === '+' && /['"`]/.test(src.slice(n.start, n.end))) {
          text(joined(n), at, line, ctx.shown || LABELLED.test(ctx.key || ''));
          return inside(n, at, {});
        }
        if (/^[!=]==?$/.test(n.operator))
          return [n.left, n.right].forEach(x => x.type !== 'StringLiteral' && walk(x, at));
        walk(n.left, at);
        return walk(n.right, at);
      case 'JSXElement':
      case 'JSXFragment': {
        if (n.openingElement) {
          walk(n.openingElement.name, at);
          for (const a of n.openingElement.attributes) {
            if (a.type === 'JSXSpreadAttribute') walk(a.argument, at);
            else if (a.value?.type === 'StringLiteral') {
              if (!MUTE_JSX.test(a.name.name)) say(at, a.value.value, true, line);
            } else walk(a.value, at, { shown: !MUTE_JSX.test(a.name.name) });
          }
        }
        let run = '';
        const end = () => {
          say(at, run, true, line);
          run = '';
        };
        for (const c of n.children) {
          if (c.type === 'JSXText') run += c.value.replace(/\s*\n\s*/g, ' ');
          else if (c.type === 'JSXExpressionContainer') {
            if (c.expression.type === 'StringLiteral') run += c.expression.value;
            else if (c.expression.type !== 'JSXEmptyExpression') {
              run += '{}';
              walk(c.expression, at, { shown: true });
            }
          } else {
            end();
            walk(c, at);
          }
        }
        return end();
      }
      case 'JSXIdentifier':
        at.refs.push({ name: n.name });
        return;
      case 'JSXMemberExpression':
        at.refs.push({ of: n.object.name, name: n.property.name });
        return;
      case 'MemberExpression':
      case 'OptionalMemberExpression': {
        let o = n.object;
        while (/^TS|Parenthesized/.test(o.type)) o = o.expression;
        const prop = n.computed ? (n.property.type === 'StringLiteral' ? n.property.value : '') : keyName(n.property);
        if (n.computed) walk(n.property, at);
        if (o.type === 'Identifier') at.refs.push({ of: o.name, name: prop });
        else {
          // window.Grader.setLevel
          const inner =
            /MemberExpression$/.test(o.type) && /^(window|W|globalThis)$/.test(o.object?.name || '')
              ? keyName(o.property)
              : '';
          at.refs.push({ of: inner || '?', name: prop });
          if (!inner) walk(o, at);
        }
        return;
      }
      case 'Identifier':
        at.refs.push({ name: n.name });
        return;
    }
    if (n.type.startsWith('TS')) return;
    const passes =
      /^(ConditionalExpression|LogicalExpression|ArrayExpression|ObjectExpression|ParenthesizedExpression|SequenceExpression)$/.test(
        n.type,
      );
    for (const [k, v] of Object.entries(n)) {
      if (
        /^(loc|leadingComments|trailingComments|innerComments|typeAnnotation|typeParameters|returnType|typeArguments|extra)$/.test(
          k,
        )
      )
        continue;
      if (n.type === 'ConditionalExpression' && k === 'test') walk(v, at);
      else if (v && typeof v === 'object') walk(v, at, passes || isFn(n) ? ctx : {});
    }
  }
  const program = parse(p, src);
  walk(program.body, top);
  return { p, nodes, imports, owners, quoted };
}

function tsFiles(root, entries) {
  const seen = new Set(entries.flatMap(e => pageFiles(root, e)));
  // Files a page loads when it is first opened, by address (teacher/router.ts).
  for (let more = true; more;) {
    more = false;
    for (const p of [...seen]) {
      if (!/\.(m?js|ts|tsx)$/.test(p)) continue;
      for (const m of code(read(join(root, p))).matchAll(/['"]\/((?:teacher|shared)\/[\w-]+\.(?:ts|js))['"]/g))
        if (!seen.has(m[1]) && existsSync(join(root, m[1])))
          for (const q of pageFiles(root, m[1])) (seen.add(q), (more = true));
    }
  }
  return [...seen].filter(
    p =>
      /\.(m?js|ts|tsx|html)$/.test(p) && !DATA_FILES.test('/' + p) && !p.startsWith('vendor/') && !p.startsWith('..'),
  );
}

/** What an app does by page: `calls`, each with the functions it is reached through, and `words`. */
export function appInventory({ root = process.cwd(), entries, own, types = 'types/database.d.ts', reach = 8 }) {
  const rpcs = rpcNames(join(root, types));
  const files = tsFiles(root, entries).map(p => readFile(p, read(join(root, p)), rpcs));
  const byPath = new Map(files.map(f => [f.p, f]));
  const named = new Map();
  const everywhere = new Map();
  const ownerIn = new Map();
  for (const f of files) {
    const names = new Map();
    for (const n of f.nodes) {
      for (const name of [n.name, ...(n.also || [])]) names.set(name, [...(names.get(name) || []), n]);
      everywhere.set(n.name, [...(everywhere.get(n.name) || []), n]);
    }
    named.set(f.p, names);
    for (const o of f.owners) ownerIn.set(o, [...(ownerIn.get(o) || []), f.p]);
  }
  /* A function nobody names but the line that makes it, and the list its file hands out, draws nothing (rowSource in
     teacher/report-questionnaire.ts). One behind a switch that is always off still counts: only a person can tell. */
  const dead = new Set();
  const isDead = n => dead.has(n);
  const srcs = new Map(files.map(f => [f.p, read(join(root, f.p))]));
  for (let found = 1; found;) {
    const uses = new Map();
    const count = (name, n) => uses.set(name, (uses.get(name) || 0) + n);
    for (const [p, src] of srcs) {
      const text = p.endsWith('.html') ? src : code(src);
      for (const m of text.matchAll(/[A-Za-z_$][\w$]*/g)) count(m[0], 1);
      for (const m of text.matchAll(/\bfunction\s*\*?\s+([\w$]+)|\b(?:const|let|var)\s+([\w$]+)\s*=/g))
        count(m[1] || m[2], -1);
      for (const m of text.matchAll(/\b([\w$]+)\s*:\s*\1\b|\bwindow\.([\w$]+)\s*=\s*\2\b/g)) count(m[1] || m[2], -2);
      for (const m of text.matchAll(
        /^\s*(?:async\s+)?([\w$]+)(?:,$|\s*:\s*(?:async\s*)?function|\s*\([^()]*\)\s*\{$)/gm,
      ))
        count(m[1], -1);
    }
    // What only a dead function names is dead too: its text goes, and the rest is counted again.
    const gone = files
      .flatMap(f => f.nodes)
      .filter(n => n.span && !dead.has(n) && String(n.name).length > 3 && uses.has(n.name) && uses.get(n.name) <= 0);
    found = gone.length;
    for (const n of gone) {
      dead.add(n);
      const src = srcs.get(n.p);
      const [a, b] = n.span;
      srcs.set(n.p, src.slice(0, a) + src.slice(a, b).replace(/[^\n]/g, ' ') + src.slice(b));
    }
  }
  const target = (f, from) => relative(root, resolve(root, dirname(f.p), from));
  const isWide = name =>
    !!name && name.length > 4 && /.[A-Z_]/.test(name) && !GENERIC.has(name) && !/^on[A-Z]/.test(name);
  function resolveRef(f, r) {
    if (r.node) return [r.node];
    const home = named.get(f.p);
    // Through `import { x } from`, and a file that only passes it on.
    const imported = (file, name, tries = 0) => {
      const g = byPath.get(file);
      if (!g) return [];
      const hit = named.get(file).get(name);
      if (hit) return hit;
      const on = g.imports.get(name);
      return on && tries < 4 ? imported(target(g, on.from), on.name, tries + 1) : [];
    };
    if (r.of === undefined || /^(window|W|globalThis)$/.test(r.of)) {
      if (r.of === undefined && home.has(r.name)) return home.get(r.name);
      const i = f.imports.get(r.name);
      if (i && r.of === undefined) return imported(target(f, i.from), i.name);
      if (r.of !== undefined || isWide(r.name))
        return (ownerIn.get(r.name) || []).slice(0, 2).flatMap(p => named.get(p).get(r.name) || []);
      return [];
    }
    const i = f.imports.get(r.of);
    if (i) {
      const file = target(f, i.from);
      if (i.name === '*') return imported(file, r.name);
      return named.get(file)?.get(r.name) || imported(file, i.name);
    }
    const files = (ownerIn.get(r.of) || []).slice(0, 2);
    const hits = files.flatMap(p => named.get(p).get(r.name) || []);
    if (hits.length) return hits;
    if (files.length && /^[A-Z]/.test(r.of)) return files.flatMap(p => named.get(p).get(r.of) || []);
    if (home.has(r.of)) return home.get(r.of);
    const wide = everywhere.get(r.name) || [];
    return isWide(r.name) && wide.length <= 2 ? wide : [];
  }
  const fileOf = new Map(files.flatMap(f => f.nodes.map(n => [n, f])));
  const cache = new Map();
  const next = n => {
    if (!cache.has(n)) cache.set(n, [...new Set(n.refs.flatMap(r => resolveRef(fileOf.get(n), r)))]);
    return cache.get(n);
  };
  const bucket = name => {
    for (const f of files) {
      const m = read(join(root, f.p)).match(
        new RegExp(`(?:const|var|let)\\s+${name}\\s*(?::[^=]*)?=\\s*['"]([^'"]+)['"]`),
      );
      if (m) return m[1];
    }
    return name;
  };
  const callName = c =>
    c.call || `storage ${/^[A-Za-z_$][\w$]*$/.test(c.storage) ? bucket(c.storage) : c.storage}: ${c.does}`;
  const label = n => `${n.p}${n.name === '<file>' ? '' : ' ' + n.name}`;
  const pages = {};
  const reached = new Set();
  const isOwn = p => own.test(p) || pageOf(p) !== 'Shared';
  for (const page of [...PAGES.map(([name]) => name), 'Shared']) {
    const starts = files
      .filter(f => pageOf(f.p) === page && (page !== 'Shared' || own.test(f.p)))
      .flatMap(f => f.nodes)
      .filter(n => !isDead(n));
    const from = new Map(starts.map(n => [n, null]));
    let edge = starts;
    for (let hop = 0; hop < reach && edge.length; hop++) {
      const more = [];
      for (const n of edge)
        for (const to of next(n)) {
          if (from.has(to) || isDead(to) || (isOwn(to.p) && pageOf(to.p) !== page)) continue;
          from.set(to, n);
          more.push(to);
        }
      edge = more;
    }
    const calls = new Map();
    const words = new Map();
    for (const n of from.keys()) {
      reached.add(n);
      for (const c of n.calls) {
        const name = callName(c);
        const via = [];
        for (let at = n; at; at = from.get(at)) via.push(label(at));
        if (!calls.has(name) || calls.get(name).length > via.length) calls.set(name, via);
      }
      for (const w of n.words) {
        if (!words.has(w.words)) words.set(w.words, []);
        words.get(w.words).push(`${n.p}:${w.line}`);
      }
    }
    if (!starts.length) continue;
    pages[page] = {
      files: [...new Set(starts.map(n => n.p))].sort(),
      calls: [...calls]
        .map(([call, via]) => ({ call, via: via.reverse() }))
        .sort((a, b) => a.call.localeCompare(b.call)),
      words: [...words].map(([words, at]) => ({ words, at })).sort((a, b) => a.words.localeCompare(b.words)),
    };
  }
  // Every quoted word starting with a capital, for one that is only told to be a label where it is drawn.
  const quoted = [
    ...new Set(files.filter(f => isOwn(f.p) || f.nodes.some(n => reached.has(n))).flatMap(f => [...f.quoted])),
  ].sort();
  return { files: files.length, pages, quoted };
}

export const desktopInventory = ({ root } = {}) =>
  appInventory({
    root,
    entries: ['teacher/app.html', 'teacher/entry-early.js', 'teacher/entry.js', 'login.html', 'shared/login-entry.ts'],
    own: /^(teacher\/|login\.html)/,
  });
export const reactInventory = ({ root } = {}) =>
  appInventory({ root, entries: ['app/index.html', 'app/main.tsx'], own: /^(app|features|ui)\// });

/* Same words, however they are cut: no values, one kind of quote, no spaces at the ends. */
const plain = s =>
  s
    .replace(/\{\}/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/^[\s·:,–—()-]+|[\s·:,–—()-]+$/g, '')
    .trim();
const loose = s =>
  plain(s)
    .toLowerCase()
    .replace(/[^a-z0-9%+ ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
/** One word added, dropped or changed; in a long sentence, a quarter of them. */
function near(a, b) {
  const x = a.split(' ');
  const y = b.split(' ');
  const most = Math.max(x.length, y.length);
  // One word in common is not the same words.
  if (x.filter(w => y.includes(w)).length < 2 || Math.abs(x.length - y.length) > Math.ceil(most / 4)) return false;
  let row = y.map((_, i) => i + 1);
  row.unshift(0);
  for (let i = 1; i <= x.length; i++) {
    const now = [i];
    for (let j = 1; j <= y.length; j++)
      now[j] = Math.min(row[j] + 1, now[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    row = now;
  }
  return row[y.length] <= (most < 8 ? 1 : Math.floor(most / 4));
}
function wordIndex(inv) {
  const all = [];
  for (const [page, p] of Object.entries(inv.pages))
    for (const w of p.words)
      all.push({ page, words: w.words, at: w.at[0], plain: plain(w.words), loose: loose(w.words) });
  const by = key => {
    const m = new Map();
    for (const w of all) m.set(w[key], [...(m.get(w[key]) || []), w]);
    return m;
  };
  return {
    all,
    quoted: new Set(inv.quoted.map(loose)),
    plain: by('plain'),
    loose: by('loose'),
    text: ` ${all.map(w => w.loose).join(' ¦ ')} `,
  };
}
/** A sentence put together from two pieces, which nowhere stands whole ("Showing" + "every hidden assessment"). */
function inPieces(l, text) {
  const words = l.split(' ');
  if (words.length < 4) return false;
  const sizes = [];
  for (let at = 0; at < words.length;) {
    let end = words.length;
    while (end > at && !text.includes(` ${words.slice(at, end).join(' ')} `)) end--;
    if (end === at || sizes.length === 2) return false;
    sizes.push(end - at);
    at = end;
  }
  return Math.max(...sizes) >= (sizes.includes(1) ? 4 : 3);
}
/** Where the other app has these words: the same page first. */
function find(words, page, index) {
  const best = hits => hits.find(h => h.page === page) || hits[0];
  const p = plain(words);
  const l = loose(words);
  if (!l) return { found: 'same' };
  const same = index.plain.get(p);
  if (same) return best(same).page === page ? { found: 'same' } : { found: 'elsewhere', as: best(same) };
  const cased = index.loose.get(l);
  if (cased) return { found: 'changed', as: best(cased) };
  if (l.includes(' ')) {
    if (index.text.includes(` ${l} `))
      return { found: 'within', as: index.all.find(w => ` ${w.loose} `.includes(` ${l} `)) };
    const parts = plain(words)
      .split(/(?<=[.?!])\s+/)
      .map(loose)
      .filter(Boolean);
    if (parts.length > 1 && parts.every(x => index.text.includes(` ${x} `))) return { found: 'within', as: null };
    const alike = index.all.filter(w => near(l, w.loose));
    if (alike.length) return { found: 'changed', as: best(alike) };
  }
  if (inPieces(l, index.text)) return { found: 'within', as: null };
  return index.quoted.has(l) ? { found: 'elsewhere' } : { found: 'missing' };
}
export function compareInventories(today, react) {
  const there = wordIndex(react);
  const here = wordIndex(today);
  const callsAnywhere = inv => new Set(Object.values(inv.pages).flatMap(p => p.calls.map(c => c.call)));
  const reactCalls = callsAnywhere(react);
  const todayCalls = callsAnywhere(today);
  // A word of a shared file is every page's that reaches it: listed once, on the first.
  const listed = new Set();
  const once = w => {
    const key = w.words + w.at[0];
    if (listed.has(key)) return false;
    listed.add(key);
    return true;
  };
  const pages = {};
  const show = (w, f) => ({
    words: w.words,
    at: w.at[0],
    ...(f.as && { as: f.as.words, asPage: f.as.page, asAt: f.as.at }),
  });
  for (const page of [...PAGES.map(([name]) => name), 'Shared']) {
    const a = today.pages[page] || { calls: [], words: [] };
    const b = react.pages[page] || { calls: [], words: [] };
    const has = new Set(b.calls.map(c => c.call));
    const had = new Set(a.calls.map(c => c.call));
    const out = {
      same: 0,
      callsMissing: [],
      callsNew: [],
      missing: [],
      changed: [],
      elsewhere: [],
      within: [],
      newOnly: [],
    };
    for (const c of a.calls) if (!has.has(c.call)) out.callsMissing.push({ ...c, elsewhere: reactCalls.has(c.call) });
    for (const c of b.calls) if (!had.has(c.call)) out.callsNew.push({ ...c, elsewhere: todayCalls.has(c.call) });
    for (const w of a.words) {
      const f = find(w.words, page, there);
      if (f.found === 'same') out.same++;
      else if (once(w)) out[f.found].push(show(w, f));
    }
    for (const w of b.words)
      if (find(w.words, page, here).found === 'missing' && once(w)) out.newOnly.push(show(w, {}));
    pages[page] = out;
  }
  return pages;
}

export function appMarkdown(inv, title) {
  const out = [`# ${title}\n`, `Read from the source (${inv.files} files); a list to check by hand, never a verdict.`];
  for (const [page, p] of Object.entries(inv.pages)) {
    out.push(
      `\n## ${page}\n`,
      `Server calls (${p.calls.length}): ${p.calls.map(c => '`' + c.call + '`').join(', ')}\n`,
    );
    out.push(`Words (${p.words.length}): ${p.words.map(w => w.words).join(' · ')}`);
  }
  return out.join('\n');
}
export function compareMarkdown(pages) {
  const out = [
    "# Today's desktop app beside the rebuilt web app\n",
    'Read from the source; a list to check by hand, never a verdict.',
  ];
  const list = (what, xs, line) =>
    xs.length && out.push(`\n### ${what} (${xs.length})\n`, ...xs.map(x => `- ${line(x)}`));
  for (const [page, p] of Object.entries(pages)) {
    out.push(`\n## ${page} (${p.same} the same)`);
    list(
      'Server calls only today’s makes',
      p.callsMissing,
      c => `\`${c.call}\`${c.elsewhere ? ' (another new page makes it)' : ''}: ${c.via.join(' → ')}`,
    );
    list(
      'Server calls only the new one makes',
      p.callsNew,
      c => `\`${c.call}\`${c.elsewhere ? ' (another of today’s pages makes it)' : ''}: ${c.via.join(' → ')}`,
    );
    list('Words only today’s has', p.missing, w => `“${w.words}” (${w.at})`);
    list('Words changed', p.changed, w => `“${w.words}” is “${w.as}” (${w.asAt})`);
    list('Words only the new one has', p.newOnly, w => `“${w.words}” (${w.at})`);
  }
  return out.join('\n');
}
