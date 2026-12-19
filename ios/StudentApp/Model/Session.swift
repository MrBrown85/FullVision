import Foundation
import Observation
import StudentAPI

/// Who is signed in, and the class they have open.
///
/// A session has no end of its own: it lasts until Sign Out, or until the server says its card or class is over
/// (docs/decisions/2026-12-07-card-stays-signed-in.md). Every answer is checked against `turn`, so one that lands
/// after the student has signed out or switched class is dropped.
@MainActor @Observable
final class Session {
  enum Section: Hashable { case bulletins, assignments, learning, reflect }
  enum Place { case start, opening, page(ClassPage), unreached }

  var section: Section = .assignments
  /// A piece Assignments should bring into view.
  var bringUp: String?
  private(set) var place: Place
  /// Why the card's first screen is showing, when the student did not ask for it.
  private(set) var message: String?
  /// Demo Mode's grading, or nil for a real card.
  private(set) var demo: DemoClass.Grading?

  private(set) var server: any StudentServer
  private let live: any StudentServer
  private let store: any SessionStore
  private var signedIn: SignedIn?
  /// The open class's handouts; gone with the session.
  private(set) var handouts: Handouts?
  private var opened: Set<String> = []
  private var turn = 0
  private(set) var readAt = Date.distantPast
  private var reading = false

  init(live: any StudentServer = LiveServer(), store: any SessionStore = Keychain()) {
    self.live = live
    self.store = store
    let kept = store.read()
    server = live
    signedIn = kept
    place = kept == nil ? .start : .opening
  }

  var page: ClassPage? { if case .page(let page) = place { page } else { nil } }
  var firstName: String { page?.reply.student.first_name ?? "" }
  var token: String? { signedIn?.token }

  // MARK: Signing in and out

  /// A card passed its check: a new session, or a class that joined this one (then there is no new token).
  func start(_ reply: VerifyReply) async {
    guard let token = reply.session_token ?? signedIn?.token else { return leave(Refusal().words) }
    await open(SignedIn(token: token, enrollment: reply.enrollment_id))
  }

  func startDemo(check: String = "identity") {
    demo = .proficiency
    server = DemoServer(check: check)
  }

  func setDemo(_ grading: DemoClass.Grading) async {
    guard let signedIn, let page, demo != nil else { return }
    demo = grading
    server = DemoServer(grading: grading, keeping: page.reply.classes.map(\.enrollment_id))
    await open(signedIn, staying: true)
  }

  func signOut() {
    if let token { tellServer(token) }
    leave(nil)
  }

  func leaveDemo() { if signedIn == nil { leave(nil) } }

  private func tellServer(_ token: String) {
    let server = server
    Task { try? await server.done(session: token) }
  }

  private func leave(_ words: String?) {
    turn += 1
    if demo == nil { store.write(nil) }
    demo = nil
    server = live
    signedIn = nil
    handouts = nil
    opened = []
    bringUp = nil
    reading = false
    section = .assignments
    message = words
    place = .start
  }

  // MARK: The page

  func switchClass(to enrollment: String) async {
    guard let token, enrollment != signedIn?.enrollment else { return }
    await open(SignedIn(token: token, enrollment: enrollment))
  }

  /// The app opened with a student signed in, or Try Again.
  func resume() async {
    if let signedIn, page == nil { await open(signedIn) }
  }

  private func open(_ next: SignedIn, staying: Bool = false) async {
    turn += 1
    let mine = turn
    signedIn = next
    handouts = Handouts(server: server, signedIn: next)
    if demo == nil { store.write(next) }
    message = nil
    reading = false
    if !staying {
      section = .assignments
      bringUp = nil
      place = .opening
    }
    do throws(Refusal) {
      let reply = try await server.page(next)
      guard mine == turn else { return }
      try show(reply)
    } catch {
      guard mine == turn else { return }
      if error.endsSession { end(error) } else { place = .unreached }
    }
  }

  /// Asks again when the student looks back and what is there is older than 20 seconds (s/page-reread.ts). A call that
  /// fails changes nothing and says nothing.
  func lookAgain(now: Date = Date(), force: Bool = false) async {
    guard let signedIn, page != nil, demo == nil, !reading, force || now.timeIntervalSince(readAt) > 20 else { return }
    let mine = turn
    reading = true
    let answer: Result<PageReply, Refusal>
    do throws(Refusal) { answer = .success(try await server.page(signedIn)) } catch { answer = .failure(error) }
    guard mine == turn else { return }
    reading = false
    switch answer {
    case .success(let reply): try? show(reply)
    case .failure(let refusal): if refusal.endsSession { end(refusal) }
    }
  }

  /// A reply with no results cannot be drawn: the app works out no grade.
  private func show(_ reply: PageReply) throws(Refusal) {
    guard reply.results != nil else { throw Refusal() }
    readAt = Date()
    place = .page(ClassPage(reply: reply, today: .today))
  }

  private func end(_ refusal: Refusal) {
    if refusal.code != "signed_out", let token { tellServer(token) }
    leave(refusal.pageWords)
  }

  // MARK: What is new

  /// A blue dot: it came back and the student has not opened it.
  func isNew(_ piece: Piece) -> Bool {
    piece.result.kind == .back && piece.result.unseen && !piece.result.result.text.isEmpty && !opened.contains(piece.id)
  }
  var newCount: Int { page?.work.filter(isNew).count ?? 0 }

  /// The student opened a piece's feedback. The teacher sees that they did.
  func open(_ piece: Piece) {
    guard let signedIn, piece.result.unseen, opened.insert(piece.id).inserted else { return }
    let server = server
    Task { try? await server.seen([piece.id], signedIn) }
  }

  /// Missing work on My Learning opens its card on Assignments.
  func showOnAssignments(_ piece: Piece) {
    section = .assignments
    bringUp = piece.id
  }
}
