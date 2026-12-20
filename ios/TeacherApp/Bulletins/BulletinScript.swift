import Foundation

/// What the screen asks the data layer, as the phone page asks it (teacher-mobile/tab-bulletins.ts, bulletins-edit.ts):
/// one expression for each read and each save. `cid` is the class on screen.
@MainActor
enum BulletinScript {
  /// The feed, as the screen draws it: the class's bulletins oldest first (the web's `MBulletinsModel.feedModel`,
  /// turned over, with what a bubble also needs), which reminder holds the bar (the web's `pinned` and
  /// `MBulletinPinDone.mark`), the pieces a reminder can be linked to, and delete refusals waiting in the outbox. A
  /// refusal stays there until `dismiss` is told it was read.
  static func feed(_ cid: String) -> String {
    """
    (() => {
      const cid = \(Teacher.quote(cid)), demo = isDemoMode(), state = demo ? 'ok' : bulletinsState(cid);
      const offered = demo || bulletinsOffered(cid) || state === 'failed';
      const M = MBulletinsModel, stamp = b => (b.waiting ? b.created_at : b.posted_at || b.created_at) || '';
      const list = offered ? getBulletins(cid) : [], byId = {}, refused = [];
      list.forEach(b => { byId[String(b.id)] = b; });
      const dead = window.v2Queue && window.v2Queue.deadLetter ? window.v2Queue.deadLetter() || [] : [];
      dead.forEach(e => {
        const id = e && e.endpoint === 'delete_bulletin' && e.payload ? String(e.payload.p_bulletin_id || '') : '';
        if (!id || !byId[id]) return;
        refused.push({ id: String(e.id), bulletin: id,
          message: _bltMessage({ code: e.last_code, message: e.last_error }, 'delete_bulletin') });
      });
      const items = M.feedModel(list).reverse().map(m => {
        const b = byId[m.id];
        return {
          id: m.id, key: m.key, waiting: m.waiting, isReminder: m.reminder,
          canTakeBack: !!(b.waiting && b.key && bulletinCanTakeBack(cid, b.key)),
          pinned: !m.waiting && m.pinned, until: b.pinned_until || '', untilText: M.dayText(b.pinned_until),
          assessmentID: b.assessment_id || '', linkURL: b.link_url || '', linkTitle: b.link_title || '',
          body: m.body, reactions: b.reactions_on === true, edited: !!b.edited_at, at: stamp(b), day: m.day,
          seen: m.seen,
          files: (b.files || []).map(f => ({ id: String(f.id), isPhoto: f.kind === 'photo', title: f.title || '',
            pages: Number(f.page_count) || 1, ready: b.waiting || f.status === 'ready' || (f.paths || []).length > 0 }))
        };
      });
      const bar = StudentBulletinsView.pinned(MBulletinPinDone.mark(
        list.map(b => Object.assign({}, b, { pinned: !b.waiting && !!b.pinned }))));
      const pieces = offered ? (getAssessments(cid) || []).filter(a => _bltAssessmentOk(a.id))
        .map(a => ({ id: a.id, title: a.title || 'Untitled' })) : [];
      return { state: demo ? 'ok' : state, offered, pageOn: !!getBulletinsMeta(cid).page_on, today: _bltToday(cid),
        items, refused, reminderID: bar ? String(bar.id) : '', pieces };
    })()
    """
  }

  /// Delete refusals the screen has read, let go of in the outbox.
  static func dismiss(_ refused: [String]) -> String {
    """
    (() => {
      const ids = \(BulletinDraft.json(refused));
      if (window.v2Queue && window.v2Queue.deadLetter)
        window.v2Queue.deadLetter().forEach(e => {
          if (e && ids.includes(String(e.id))) window.v2Queue.dismissDeadLetter(e.id);
        });
    })()
    """
  }

  static func refresh(_ cid: String) -> String { "refreshBulletins(\(Teacher.quote(cid)), { force: true })" }

  /// The addresses of a file's pages, in order, as `engine.picture` takes them.
  static func pages(_ cid: String, file: String) -> String {
    """
    (async () => {
      const cid = \(Teacher.quote(cid)); let hit = null;
      getBulletins(cid).forEach(b =>
        (b.files || []).forEach(f => { if (String(f.id) === \(Teacher.quote(file))) hit = { b, f }; }));
      if (!hit) return [];
      if (hit.b.waiting) {
        const shot = hit.f.kind === 'photo' && hit.b.key ? await getBulletinWaitingPicture(hit.b.key) : null;
        return shot && shot.url ? [shot.url] : [];
      }
      const out = [];
      for (let i = 0; i < hit.f.page_count; i++)
        out.push(((await getBulletinPage(cid, hit.f, i)) || {}).url || 'about:blank');
      return out;
    })()
    """
  }

  /// The pictures held for the screen, let go when the tab is left.
  static let release = """
    (() => {
      releaseBulletinPictures();
      if (typeof releaseBulletinWaitingPictures === 'function') releaseBulletinWaitingPictures();
    })()
    """

  /// Ticking a reminder off its bar hides it on this phone only (the web's `MBulletinPinDone`).
  static func hide(_ id: String) -> String {
    "MBulletinPinDone.play({ getAttribute: () => \(Teacher.quote(id)), closest: () => null }, () => {}, null)"
  }

  /// Pinning it again shows it again.
  static func unhide(_ id: String) -> String { "MBulletinPinDone.forget(\(Teacher.quote(id)))" }

  static let outcome = "o => ({ ok: !!(o && o.ok), gone: !!(o && o.gone), message: (o && o.message) || '' })"

  static func pin(_ cid: String, _ id: String, on: Bool) -> String {
    "setBulletinPinned(\(Teacher.quote(cid)), \(Teacher.quote(id)), \(on)).then(\(outcome))"
  }

  /// A delete refused (not one for a bulletin already gone): its words come back, and the outbox's refusal is named so
  /// it can be let go once they are read.
  static func delete(_ cid: String, _ id: String) -> String {
    """
    deleteBulletin(\(Teacher.quote(cid)), \(Teacher.quote(id))).then(o => {
      const q = window.v2Queue, refused = o && !o.ok && !o.gone && q && q.deadLetter ? q.deadLetter() : [];
      return Object.assign((\(outcome))(o), { refused: refused
        .filter(e => e && e.endpoint === 'delete_bulletin' && e.payload
          && e.payload.p_bulletin_id === \(Teacher.quote(id)))
        .map(e => String(e.id)) });
    })
    """
  }

  static func takeBackState(_ cid: String, _ key: String) -> String {
    "bulletinTakeBackState(\(Teacher.quote(cid)), \(Teacher.quote(key)))"
  }

  static func takeBack(_ cid: String, _ key: String) -> String {
    "takeBackBulletin(\(Teacher.quote(cid)), \(Teacher.quote(key)))"
  }

  /// Who has seen it, by name, in the class-list order the data layer gives.
  static func seen(_ cid: String, _ id: String) -> String {
    """
    (async () => {
      const cid = \(Teacher.quote(cid)), id = \(Teacher.quote(id)), d = await getBulletinSeen(cid, id);
      const students = getStudents(cid) || [];
      const who = ids => (ids || []).map(s => { const st = students.find(x => x.id === s);
        return { id: s, name: st ? displayName(st) : 'A student' }; });
      const b = getBulletins(cid).find(x => x.id === id), r = d.reactions || {};
      return { ok: !!d.ok, title: b ? MBulletinsModel.seenLine(b).main : '',
        notSeen: who(d.not_seen), seen: who(d.seen),
        reactions: b && b.reactions_on ? [['Have a Question', r.question], ['Got It', r.got_it], ['Done', r.done]]
          .map(([word, ids]) => ({ word, who: who(ids) })).filter(g => g.who.length) : [],
        paused: who(d.paused), noCard: who(d.no_card) };
    })()
    """
  }

  static func showAgain(_ cid: String, _ id: String) -> String {
    "showBulletinAgain(\(Teacher.quote(cid)), \(Teacher.quote(id))).then(\(outcome))"
  }

  /// The bulletins that were not posted, each offered back (shared/data-bulletins.ts, getReturnedBulletins).
  static func returned(_ cid: String) -> String {
    """
    (getReturnedBulletins(\(Teacher.quote(cid))) || []).map(e => ({ key: e.key, message: e.message || '',
      words: String((e.bulletin && e.bulletin.body) || '').trim(), kind: (e.bulletin || {}).kind || 'announcement',
      until: (e.bulletin || {}).pinned_until || '', assessmentID: (e.bulletin || {}).assessment_id || '',
      linkURL: (e.bulletin || {}).link_url || '', linkTitle: (e.bulletin || {}).link_title || '',
      reactions: (e.bulletin || {}).reactions_on === true }))
    """
  }

  static func dropReturned(_ cid: String, _ key: String) -> String {
    "dropReturnedBulletin(\(Teacher.quote(cid)), \(Teacher.quote(key)))"
  }
}
