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
