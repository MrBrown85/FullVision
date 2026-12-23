// Add Work on the phone (ios/TeacherApp/AddWork/): what is waiting to be added while its sheet is open, for the
// screens to draw. The rules are the web's own files, called here: who is listed and what a student's row can do
// (teacher/add-work-class.ts, add-work-stage.ts), how a scan is cut and named (add-work-split-model.ts,
// teacher-mobile/split-scan-model.ts), what a sticker says (add-work-split-stickers.ts) and whose name a line of words
// is (shared/name-match.ts). The words are the phone page's (teacher-mobile/add-work.ts, split-scan.ts) and, for the
// class, the desktop's.
//
// A page, from the app: { key, blob, thumb, hash, width, height, sharpness, codes }. `key` is the app's own name for
// its picture; `codes` is what every QR code Vision found on it says.
import { already, conflict, day, named, refusal } from './add-work-words.mjs';

const g = globalThis;
let views = 0; // how many answers were given: the app never shows an older one over a newer one
let s = null; // the open sheet: the class and assessment, its students, what waits for each, and the scan being split

const Split = () => g.AddWorkSplitModel;
const Stickers = () => g.AddWorkSplitStickers;
const name = sid => Split().full(s.byId[sid]);
const first = sid => Split().first(s.byId[sid]);
const sub = sid => g.getStudentSubmission(s.cid, sid, s.aid);
// The most pages one piece of work can have (teacher-mobile/add-work.ts, MAX_PAGES).
const MOST = 30;
const TOO_MANY = `A piece of work can have ${MOST} pages at most.`;

// The sticker on a page. A page with two students' stickers names no one (shared/scan-label-read.ts).
async function sticker({ codes }) {
  const found = new Set((codes || []).map(g.ScanLabelRead.stickerCode).filter(Boolean));
  return found.size === 1 ? { code: [...found][0], turn: 0 } : null;
}

const letGo = pages =>
  pages.forEach(p => [p.blob, p.thumb].forEach(b => b.file && g.FullVisionHost.files.release(b.file)));

/* ── The scan ── */

const ctx = { state: () => s, draw: () => Stickers().sync(s, ctx), call: (_, sid) => first(sid) };

// Each page's sticker, read already, taken as the desktop takes it: until every page's has been, a piece waits.
async function readStickers() {
  ctx.draw();
  while (s && s.stk && s.stk.busy) await new Promise(next => setTimeout(next, 0));
}

const tile = p => ({ no: p.no, key: p.page.key, blank: p.blank, out: s.m.out(p) });
const numbers = ats =>
  ats
    .map(at => at + 1)
    .join(', ')
    .replace(/, (\d+)$/, ' and $1');

function pieceOf(p, twice, count) {
  const bad = p.sid && twice[p.sid];
  const key = s.m.page(p.first).page.key;
  const offered = p.sid || p.pending ? '' : named(s.lines[key], s.list);
  return {
    at: p.at,
    first: p.first,
    key,
    range: g.AddWorkSplitModel.pagesText(p.spans),
    sid: p.sid,
    name: p.sid ? name(p.sid) : '',
    offered: offered && !s.m.pieces().some(o => o.sid === offered) ? { id: offered, name: name(offered) } : null,
    read: key in s.lines,
    twice: !!bad,
    note: bad
      ? `${first(p.sid)} is on pieces ${numbers(bad)}`
      : Stickers().note(s, p, ctx) || (p.sid && sub(p.sid) ? 'Already has work in' : ''),
    bySticker: p.bySticker,
    useSticker: !!(p.sticker && p.sticker.sid && p.typed && p.sticker.sid !== p.sid && p.clash < 0 && !p.wrong),
    pages: p.all.map(no => tile(s.m.page(no))),
    size: p.nos.length,
    fewer: p.nos.length > 1,
    more: p.at < count - 1 && p.nos.length < Split().maxPiece(),
  };
}

function scanView() {
  const { m } = s;
  if (!m) return null;
  const c = m.counts();
  const twice = m.twice();
  const pieces = m.pieces();
  return {
    per: m.per(),
    most: Split().maxPiece(),
    leaveOut: m.leaveOut(),
    blanks: !c.blank
      ? ''
      : m.leaveOut()
        ? g._plural(c.left, 'blank page', 'blank pages') +
          ' left out' +
          (c.blank > c.left ? `, ${c.blank - c.left} kept` : '')
        : g._plural(c.blank, 'page looks', 'pages look') + ' blank, all kept',
    byList: m.order() === 'list',
    listRefusal:
      m.order() === 'list' && !m.listFits()
        ? `Class List Order needs one piece for each student: ${g._plural(m.students(), 'student', 'students')}, ${g._plural(c.pieces, 'piece', 'pieces')}. Type the names instead.`
        : '',
    line: m.line(),
    stickers: Stickers().line(s),
    named: c.named,
    unnamed: c.unnamed,
    twice: c.twice,
    check: c.named === 1 ? 'Check the 1 Piece' : `Check the ${c.named} Pieces`,
    canCheck: m.canMatch(),
    pieces: pieces.map(p => pieceOf(p, twice, pieces.length)),
    loose: pieces.length ? [] : m.pages().map(tile),
  };
}

// The scan's pieces off the students again, before any change to the scan: a piece never goes to the name it had before.
function uncheck() {
  for (const [pid, sid] of Object.entries(s.fromScan)) s.stage.takeOff(sid, pid);
  s.fromScan = {};
}

/* ── The class ── */

// "Scan, pages 3–4", "PDF · 3 pages".
const whatOf = ({ id, from, pages }) =>
  id in s.fromScan ? from : `${from} · ${g._plural(pages.length, 'page', 'pages')}`;

function rowOf(r) {
  const work = sub(r.sid);
  return {
    id: r.sid,
    name: name(r.sid),
    first: first(r.sid),
    had: r.had,
    already: already(work),
    conflict: work ? conflict(first(r.sid), work) : null,
    pieces: r.pieces.map(p => ({ id: p.id, what: whatOf(p), key: p.pages[0].key })),
    choices: r.pieces.length ? s.stage.choices(r.sid) : [],
    choice: r.choice,
    onPaper: r.onPaper,
    note: r.note,
  };
}

function view() {
  if (!s) return null;
  // Work that came in from another device since, on the rows with nothing waiting.
  for (const r of s.stage.rows()) {
    const had = g._had(sub(r.sid));
    if (!r.pieces.length && had !== r.had) s.stage.setHad(r.sid, had);
  }
  const c = s.stage.counts();
  const added = Object.keys(s.added);
  const inScan = s.scanned.filter(sid => s.added[sid]);
  const left = s.m ? s.m.pieces().length : 0;
  const students = n => g._plural(n, 'Student', 'Students');
  return {
    no: ++views,
    title: g._piece(s.cid, s.aid)?.title || 'Untitled',
    rows: s.stage.rows().map(rowOf),
    ready: c.ready,
    waiting: c.files,
    notIn: c.notIn,
    label: s.stage.buttonLabel(),
    said: s.said,
    doneTitle:
      added.length > 0 || s.paper === 0
        ? 'Added Work for ' + students(added.length)
        : `Set ${students(s.paper)} to Handed In on Paper`,
    paperLine: added.length > 0 && s.paper > 0 ? s.paper + ' set to Handed in on paper' : '',
    leftLine: left ? g._plural(left, 'piece', 'pieces') + ' left on the scan.' : '',
    still: s.stage
      .rows()
      .filter(r => r.had === 'none' && !s.left.includes(r.sid))
      .map(r => ({ id: r.sid, name: name(r.sid) })),
    // What leaving lets go.
    waits: left
      ? g._plural(left, 'piece is', 'pieces are') + ' waiting.'
      : g._plural(Math.max(c.files, s.shared), 'file is', 'files are') + ' waiting.',
    done: (added.length > 0 || s.paper > 0) && !s.stopped && !c.files && !c.paper,
    scanOrder: inScan.length
      ? inScan.concat(s.list.map(st => st.id).filter(id => s.added[id] && !inScan.includes(id)))
      : [],
    scan: scanView(),
  };
}

/** Add Work for N Students: one student, one write, one after another (AddWorkStage.run). */
async function run() {
  const at = s;
  const { cid, aid } = at;
  const sent = {};
  const kept = sid => res => {
    if (res && res.result === 'sent') sent[sid] = true;
    return res;
  };
  at.progress = 'Adding…';
  const out = await g.AddWorkStage.run(
    at.stage,
    {
      add: (sid, pages, mode) => g.addStudentWorkPages(cid, sid, aid, pages, { mode }).then(kept(sid)),
      replace: (sid, pages) => g.replaceStudentWorkPages(cid, sid, aid, pages).then(kept(sid)),
      paper: sids => g.markStudentWorkOnPaper(cid, aid, sids),
    },
    { progress: (n, total) => (at.progress = `Adding ${n} of ${total}…`) },
  );
  Object.assign(at.added, sent);
  at.paper += out.paper;
  at.stopped = out.stopped;
  at.said = out.said.replace('This computer', 'This phone');
  // The pieces that were added leave the scan; every other keeps its name.
  const gone = Object.entries(at.fromScan).filter(([, sid]) => sent[sid]);
  if (gone.length) g.MSplitScanModel.settle(at.m, Object.fromEntries(gone.map(([, sid]) => [sid, true])));
  gone.forEach(([pid]) => delete at.fromScan[pid]);
  // A student no longer in the class: their piece has no name again.
  if (at.m) at.m.pieces().forEach(p => p.sid && !at.stage.row(p.sid) && at.m.name(p.at, ''));
  at.progress = '';
}

/* ── What the screens call. Each gives the sheet as it is now. ── */

const after =
  act =>
  async (...given) => {
    await act(...given);
    return view();
  };

g.FullVisionTeacher = Object.assign(g.FullVisionTeacher || {}, {
  addWork: {
    view,
    progress: () => (s && s.progress) || '',
    /** `shared`: how many files were shared into FullVision for it, not yet anyone's. */
    open: after((cid, aid, shared = 0) => {
      if (s) letGo(s.pages);
      const list = g.AddWorkClass.students(cid, g._piece(cid, aid) || {});
      s = { cid, aid, list, m: null, stk: null, lines: {}, fromScan: {}, scanned: [], choices: {} };
      Object.assign(s, { added: {}, paper: 0, said: '', stopped: null, progress: '', pages: [], left: [], shared });
      s.byId = Object.fromEntries(list.map(st => [st.id, st]));
      s.stage = g.AddWorkStage.stage(list.map(st => ({ id: st.id, had: g._had(sub(st.id)) })));
    }),
    close() {
      if (s) letGo(s.pages);
      s = null;
    },
    place: after((sid, from, pages) => {
      s.shared = 0;
      s.pages.push(...pages);
      if (s.stage.place(sid, { from, pages }).reason === 'too_many_pages') s.stage.note(sid, TOO_MANY);
    }),
    move: after((from, to, pid) => {
      const moved = s.stage.move(from, to, pid);
      if (moved.reason === 'too_many_pages') s.stage.note(to, TOO_MANY);
      if (!moved.ok || !s.fromScan[pid]) return;
      // Moved by hand: no longer the scan's to take back.
      g.MSplitScanModel.settle(s.m, { [from]: true });
      delete s.fromScan[pid];
      s.scanned = s.scanned.filter(sid => sid !== to).map(sid => (sid === from ? to : sid));
    }),
    takeOff: after((sid, pid) => {
      s.stage.takeOff(sid, pid);
      if (!s.fromScan[pid]) return;
      delete s.fromScan[pid];
      s.m.name(s.m.pieces().find(p => p.sid === sid).at, '');
    }),
    choose: after((sid, choice) => {
      s.stage.choose(sid, choice);
      s.choices[sid] = choice;
    }),
    paper: after((sid, on) => s.stage.setOnPaper(sid, on)),
    /** Leave Not In, after the run: off the Still Not In list. */
    leave: after(sid => s.left.push(sid)),
    run: after(run),
    /** On Paper after the run, for one student still not in. */
    paperNow: after(async sid => {
      const res = await g.markStudentWorkOnPaper(s.cid, s.aid, [sid]);
      s.said = res.result === 'sent' ? '' : g.AddWorkFiles.answer(res).replace('This computer', 'This phone');
    }),

    scan: after(async pages => {
      uncheck();
      s.shared = 0;
      s.pages.push(...pages);
      const M = Split();
      s.m = M.model(
        pages.map(page => ({ page, blank: M.isBlank(page.sharpness) })),
        s.list,
      );
      s.m.setPer(M.startPer(s.m.counts().kept, s.list.length));
      Stickers().configure({ read: sticker, lanes: 8 });
      await Stickers().start(s, ctx);
      await readStickers();
    }),
    /** One change to the cuts or names, by the model's own name for it: more, fewer, keep, name, setPer… */
    cut: after(async (how, ...given) => {
      uncheck();
      s.m[how](...given);
      await readStickers();
    }),
    turned: after(async (no, page) => {
      uncheck();
      s.pages.push(page);
      s.m.setPage(no, page);
      await readStickers();
    }),
    /** The words Vision read at the top of a page. */
    lines: after((key, lines) => (s.lines[key] = lines)),
    /** The students who fit the letters typed on piece `at`. */
    fits(at, text) {
      const used = {};
      s.m.pieces().forEach(p => p.sid && p.at !== at && (used[p.sid] = p.at));
      return Split()
        .matches(s.list, text, used)
        .slice(0, 5)
        .map(st => ({
          id: st.id,
          name: name(st.id),
          on: used[st.id] === undefined ? '' : 'on piece ' + (used[st.id] + 1),
        }));
    },
    check: after(() => {
      uncheck();
      s.said = '';
      s.scanned = [];
      for (const p of s.m.pieces().filter(p => p.sid)) {
        const from = 'Scan, ' + g.AddWorkSplitModel.pagesText(p.spans, false);
        const placed = s.stage.place(p.sid, { from, pages: p.nos.map(no => s.m.page(no).page) });
        if (!placed.ok) {
          s.said = TOO_MANY + ' Some pieces were not checked.';
          continue;
        }
        s.fromScan[placed.piece.id] = p.sid;
        s.scanned.push(p.sid);
        if (s.choices[p.sid]) s.stage.choose(p.sid, s.choices[p.sid]);
      }
    }),

    /* ── One student ── */
    notIn: (cid, aid) =>
      g.AddWorkClass.students(cid, g._piece(cid, aid) || {})
        .map(st => st.id)
        .filter(sid => !g.getStudentSubmission(cid, sid, aid)),
    student(cid, aid, sid) {
      const st = g.getStudents(cid).find(x => x.id === sid);
      const title = g._piece(cid, aid)?.title;
      const last = String((st && st.lastName) || '').trim();
      const called = Split().first(st);
      return st && title != null
        ? {
            id: sid,
            title,
            name: Split().full(st),
            first: called,
            short: called + (last ? ` ${last[0]}.` : ''),
            most: MOST,
            tooMany: TOO_MANY,
          }
        : null;
    },
    /** The pictures of a student's pages already in, as addresses the app reads. */
    async thumbs(cid, aid, sid) {
      const files = (g.getStudentSubmission(cid, sid, aid) || {}).files || [];
      const shown = await Promise.all(files.slice(0, 6).map(f => g.openStudentWorkPage(cid, f, 'thumb')));
      return shown.filter(Boolean).map(p => p.url);
    },
    /** Save ('new'), Add as More Pages ('add') or Replace Them ('replace'). */
    async save(cid, aid, sid, mode, pages) {
      const who = Split().first(g.getStudents(cid).find(x => x.id === sid));
      const send = how =>
        how === 'replace'
          ? g.replaceStudentWorkPages(cid, sid, aid, pages)
          : g.addStudentWorkPages(cid, sid, aid, pages, { mode: how });
      let res = await send(mode);
      // The work was taken away meanwhile: these go in as new.
      if (res.result === 'nothing_sent') res = await send('new');
      if (res.result !== 'sent') letGo(pages);
      const in_ = ['already_sent', 'on_paper'].includes(res.result);
      return {
        result: res.result,
        said: in_ ? '' : refusal(res, who),
        conflict: in_ ? conflict(who, res.submission) : null,
      };
    },

    /** The open class's assessments that take work, for the share sheet: the most Not In first. */
    offered: cid =>
      g.MSplitScanModel.assessments(cid).map(({ a, notIn }) => ({
        id: a.id,
        title: a.title || 'Untitled',
        line: [notIn + ' Not In', day(a.date) && 'Due ' + day(a.date)].filter(Boolean).join(' · '),
      })),
  },
});
