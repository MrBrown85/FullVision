import FullVisionKit
import Observation
import StudentAPI
import UIKit

/// The open class's work on its way in. A piece's photos and note stay here while the student looks at something else.
@MainActor @Observable
final class HandIns {
  /// The one on screen.
  var showing: HandIn? { didSet { if let oldValue, showing == nil { tidy(oldValue) } } }
  private(set) var all: [String: HandIn] = [:]
  /// Work Together, by piece: asked for when its hand-in opens.
  private(set) var teams: [String: TeamWork] = [:]

  private let server: any StudentServer, me: SignedIn
  private let outbox: Outbox?
  private let ended: (Refusal) -> Void, changed: () async -> Void

  /// `outbox`: nil in Demo Mode, where nothing is kept.
  init(
    server: any StudentServer, me: SignedIn, outbox: Outbox?, ended: @escaping (Refusal) -> Void,
    changed: @escaping () async -> Void
  ) {
    (self.server, self.me, self.outbox, self.ended, self.changed) = (server, me, outbox, ended, changed)
  }

  func open(_ piece: Piece, _ way: Way) {
    if let mine = all[piece.id], mine.isUnderWay || mine.way == way {
      showing = mine
      return
    }
    let new = make(piece.id, piece.title, way, writes: piece.takes.writing)
    all[piece.id] = new
    showing = new
    Task { await new.writing?.open() }
  }

  private func make(_ piece: String, _ title: String, _ way: Way, writes: Bool) -> HandIn {
    HandIn(piece: piece, title: title, way: way, writes: writes, server: server, me: me, outbox: outbox, ended: ended) {
      [weak self] in
      await self?.changed()
      if let self, self.showing?.piece != piece, let done = self.all[piece] { self.tidy(done) }
    }
  }

  /// What was on its way when the app last closed goes on.
  func pickUp() {
    for (kept, pages) in outbox?.waiting(me.enrollment) ?? [] where all[kept.piece] == nil {
      let again = make(kept.piece, kept.title, kept.way, writes: false)
      again.pickUp(kept, pages)
      all[kept.piece] = again
      Task { await again.go() }
    }
  }

  /// There is a connection again, or the student is back.
  func tryAgain() {
    for handIn in all.values where handIn.step == .waiting { Task { await handIn.go() } }
  }

  private func tidy(_ handIn: HandIn) {
    if case .done = handIn.step { all[handIn.piece] = nil }
    if handIn.step == .check, handIn.isEmpty { all[handIn.piece] = nil }
  }

  /// nil once it is taken back; otherwise why not.
  func unsend(_ piece: Piece) async -> String? {
    do throws(Refusal) {
      try await server.unsend(piece.id, revision: piece.revision?.state == "sent", me)
      await changed()
      return nil
    } catch {
      if ["signed_out", "card_stopped", "card_expired", "closed"].contains(error.code) {
        ended(error)
        return nil
      }
      if error.code != "network", error.code != "server" { await changed() }
      return switch error.code {
      case "work_closed": "This assignment is closed, so the work stays handed in. Ask your teacher."
      case "not_found", "bad_request": "This work cannot be withdrawn now. Ask your teacher."
      default: error.handInWords
      }
    }
  }

  struct OwnPage: Identifiable {
    let id: String, image: UIImage
    /// How far the picture is turned to show it, in degrees clockwise: the teacher's marks turn with it.
    var turn = 0
  }

  /// The marks given on a piece's pages, by file. Empty when there are none or they did not come.
  func marks(_ piece: String) async -> [String: [Mark]] {
    let files = (try? await server.markup(piece, me))?.files ?? []
    return Dictionary(files.compactMap { f in f.marks.map { (f.file_id, $0.marks) } }) { a, _ in a }
  }

  /// The pages handed in, as a version of them stands: the newest when none is named. A piece done One per Group shows
  /// the group's, each member's send in turn as the server has them, the student's own newest only (s/feedback.ts,
  /// pagesFrom). nil when any did not come.
  func pages(_ piece: String, version: Int? = nil, group: Bool = false) async -> [OwnPage]? {
    let mine: [WorkFile]
    if group, version == nil {
      guard let files = try? await server.groupPages(piece, me) else { return nil }
      let own = { (file: WorkFile) in file.mine != false }
      let newest = files.filter(own).map(\.version).max()
      mine = files.filter { !own($0) || $0.version == newest }
    } else {
      guard let files = try? await server.ownPages(piece, me) else { return nil }
      let wanted = version ?? files.map(\.version).max()
      mine = files.filter { $0.version == wanted }.sorted { $0.page < $1.page }
    }
    let server = server
    let asked = mine.map { file in
      Task { () -> OwnPage? in
        guard let url = URL(string: file.url), let data = try? await server.file(url), let image = UIImage(data: data),
          let picture = image.cgImage
        else { return nil }
        let turn: UIImage.Orientation = [90: .right, 180: .down, 270: .left][file.rotation ?? 0] ?? .up
        return OwnPage(
          id: file.file_id, image: UIImage(cgImage: picture, scale: 1, orientation: turn), turn: file.rotation ?? 0)
      }
    }
    var pages: [OwnPage] = []
    for page in asked { if let page = await page.value { pages.append(page) } }
    return pages.count == mine.count ? pages : nil
  }

  /// The writing handed in with a version, or nil.
  func writing(_ piece: String, version: Int? = nil) async -> WritingBody? {
    let sent = (try? await server.writing(piece, me))?.sent ?? []
    return (version == nil ? sent.first : sent.first { $0.version == version }).map { WritingBody($0.body) }
  }

  /// The student's own group on a piece, asked for once and kept while the class is open.
  func team(_ piece: String) -> TeamWork {
    if let known = teams[piece] { return known }
    let made = TeamWork(piece: piece, server: server, me: me, ended: ended)
    teams[piece] = made
    return made
  }

  /// The student signed out.
  func stop() {
    putAway()
    outbox?.empty()
  }

  /// Nothing more is sent now. What waits stays on the phone.
  func putAway() {
    all.values.forEach { $0.stop() }
    teams.values.forEach { $0.stopWatching() }
    (all, showing, teams) = ([:], nil, [:])
  }

  /// A hand-in on screen, on its way, or kept nowhere but here.
  var isMaking: Bool { showing != nil || all.values.contains { $0.isOnlyHere } }

  func saveWriting() async { for handIn in all.values { await handIn.writing?.save() } }
}
