import Foundation

/// What the screen asks the data layer, as the phone page asks it (teacher-mobile/tab-bulletins.ts, bulletins-edit.ts):
/// one expression for each read and each save. `cid` is the class on screen.
@MainActor
enum BulletinScript {
  static func quote(_ text: String) -> String { Teacher.quote(text) }

  /// The feed, as the screen draws it: the class's bulletins oldest first, each with its day, its Seen line and its
  /// files; which reminders were ticked off on this phone; the pieces a reminder can be linked to.
  static func feed(_ cid: String) -> String {
    """
    (() => {
      const cid = \(quote(cid)), demo = isDemoMode(), state = demo ? 'ok' : bulletinsState(cid);
      const offered = demo || bulletinsOffered(cid) || state === 'failed';
      const M = MBulletinsModel, stamp = b => (b.waiting ? b.created_at : b.posted_at || b.created_at) || '';
      let ticked = {};
      try { ticked = JSON.parse(localStorage.getItem('fv-t-pins-done') || '{}') || {}; } catch (e) {}
      const list = offered ? getBulletins(cid) : [], notes = {}, ids = list.map(b => String(b.id));
      const dead = window.v2Queue && window.v2Queue.deadLetter ? window.v2Queue.deadLetter() || [] : [];
      dead.forEach(e => {
        const id = e && e.endpoint === 'delete_bulletin' && e.payload ? String(e.payload.p_bulletin_id || '') : '';
        if (!id || ids.indexOf(id) < 0) return;
        notes[id] = _bltMessage({ code: e.last_code, message: e.last_error }, 'delete_bulletin');
        window.v2Queue.dismissDeadLetter(e.id);
      });
      const items = list.slice().sort((a, b) => (Date.parse(stamp(a)) || 0) - (Date.parse(stamp(b)) || 0)
          || (String(a.id) < String(b.id) ? -1 : 1)).map(b => ({
        id: String(b.id), key: b.key || '', waiting: !!b.waiting, isReminder: b.kind === 'reminder',
        canTakeBack: !!(b.waiting && b.key && bulletinCanTakeBack(cid, b.key)),
        pinned: !b.waiting && !!b.pinned, until: b.pinned_until || '', untilText: M.dayText(b.pinned_until),
        assessmentID: b.assessment_id || '', linkURL: b.link_url || '', linkTitle: b.link_title || '',
        body: b.body || '', reactions: b.reactions_on === true, edited: !!b.edited_at, at: stamp(b),
        day: M.dayLabel(stamp(b)), seen: M.seenLine(b),
        files: (b.files || []).map(f => ({ id: String(f.id), isPhoto: f.kind === 'photo', title: f.title || '',
          pages: Number(f.page_count) || 1, ready: b.waiting || f.status === 'ready' || (f.paths || []).length > 0 }))
      }));
      const pieces = offered ? (getAssessments(cid) || []).filter(a => _bltAssessmentOk(a.id))
        .map(a => ({ id: a.id, title: a.title || 'Untitled' })) : [];
      return { state: demo ? 'ok' : state, offered, pageOn: !!getBulletinsMeta(cid).page_on, today: _bltToday(cid),
        items, notes, ticked: Object.keys(ticked), pieces };
    })()
    """
  }

  static func refresh(_ cid: String) -> String { "refreshBulletins(\(quote(cid)), { force: true })" }

  /// The addresses of a file's pages, in order, as `engine.picture` takes them.
  static func pages(_ cid: String, file: String) -> String {
    """
    (async () => {
      const cid = \(quote(cid)); let hit = null;
      getBulletins(cid).forEach(b =>
        (b.files || []).forEach(f => { if (String(f.id) === \(quote(file))) hit = { b, f }; }));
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

  /// Ticking a reminder off its bar hides it on this phone only; pinning it again shows it again.
  static func tick(_ id: String, on: Bool) -> String {
    """
    (() => {
      const key = 'fv-t-pins-done'; let kept = {};
      try { kept = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) {}
      const ids = Object.keys(kept).filter(k => k !== \(quote(id))).concat(\(on ? quote(id) : "[]")).slice(-200);
      localStorage.setItem(key, JSON.stringify(Object.fromEntries(ids.map(k => [k, 1]))));
    })()
    """
  }

  static let outcome = "o => ({ ok: !!(o && o.ok), gone: !!(o && o.gone), message: (o && o.message) || '' })"

  static func pin(_ cid: String, _ id: String, on: Bool) -> String {
    "setBulletinPinned(\(quote(cid)), \(quote(id)), \(on)).then(\(outcome))"
  }

  /// A delete refused (not one for a bulletin already gone): its words come back with the outbox's refusal let go.
  static func delete(_ cid: String, _ id: String) -> String {
    """
    deleteBulletin(\(quote(cid)), \(quote(id))).then(o => {
      if (o && !o.ok && !o.gone && window.v2Queue && window.v2Queue.deadLetter) {
        window.v2Queue.deadLetter().forEach(e => {
          if (e && e.endpoint === 'delete_bulletin' && e.payload && e.payload.p_bulletin_id === \(quote(id)))
            window.v2Queue.dismissDeadLetter(e.id);
        });
      }
      return (\(outcome))(o);
    })
    """
  }

  static func takeBackState(_ cid: String, _ key: String) -> String {
    "bulletinTakeBackState(\(quote(cid)), \(quote(key)))"
  }

  static func takeBack(_ cid: String, _ key: String) -> String { "takeBackBulletin(\(quote(cid)), \(quote(key)))" }

  /// Who has seen it, by name, in the class-list order the data layer gives.
  static func seen(_ cid: String, _ id: String) -> String {
    """
    (async () => {
      const cid = \(quote(cid)), id = \(quote(id)), d = await getBulletinSeen(cid, id);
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
    "showBulletinAgain(\(quote(cid)), \(quote(id))).then(\(outcome))"
  }

  /// The bulletins that were not posted, each offered back (shared/data-bulletins.ts, getReturnedBulletins).
  static func returned(_ cid: String) -> String {
    """
    (getReturnedBulletins(\(quote(cid))) || []).map(e => ({ key: e.key, message: e.message || '',
      words: String((e.bulletin && e.bulletin.body) || '').trim(), kind: (e.bulletin || {}).kind || 'announcement',
      until: (e.bulletin || {}).pinned_until || '', assessmentID: (e.bulletin || {}).assessment_id || '',
      linkURL: (e.bulletin || {}).link_url || '', linkTitle: (e.bulletin || {}).link_title || '',
      reactions: (e.bulletin || {}).reactions_on === true }))
    """
  }

  static func dropReturned(_ cid: String, _ key: String) -> String {
    "dropReturnedBulletin(\(quote(cid)), \(quote(key)))"
  }
}
