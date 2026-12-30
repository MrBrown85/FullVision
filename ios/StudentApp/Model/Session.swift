import Foundation
import FullVisionKit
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
  /// All Classes is showing instead of one class's tabs (Session+AllClasses.swift).
  var everyClass = false
  /// A piece Assignments should bring into view.
  var bringUp: String?
  /// Goes up each time a link from outside the app is followed: Settings closes so the student sees where it went.
  var followed = 0
  /// A piece My Learning should open the feedback of.
  var feedbackUp: String?
  private(set) var place: Place
  /// Why the card's first screen is showing, when the student did not ask for it.
  private(set) var message: String?
  /// Demo Mode's grading, or nil for a real card.
  private(set) var demo: DemoClass.Grading?
  private(set) var demoRecording = DemoClass.RecSample.none

  private(set) var server: any StudentServer
  private let live: any StudentServer
  private let store: any SessionStore
  private(set) var signedIn: SignedIn?
  /// Who is signed in couldn't be read, as on a locked phone: `resume()` asks again, and until then nothing is cleared.
  private(set) var isLocked = false
  /// A page being opened, by whatever way.
  @ObservationIgnored private(set) var opening: Task<Void, Never>?
  /// The open class's handouts; gone with the session.
  private(set) var handouts: Handouts?
  private(set) var bulletins: Bulletins?
  private(set) var reflections: Reflections?
  private(set) var quizzes: Quizzes?
  /// The pieces taking a recording or a link, and each one opened.
  private(set) var recordings: Recordings?
  /// The open class's work on its way in.
  private(set) var handIns: HandIns?
  let outbox: Outbox
  /// Recordings kept on the server as they are made; sent for whoever is signed in.
  let takes: KeptTakes
  let drafts: Drafts
  /// Quiz answers not yet saved.
  let quizWaiting: Drafts
  private let device: UserDefaults
  /// What another app shares onto a piece, through FullVision's share sheet.
  let shelf: Shelf
  private var opened: Set<String> = []
  private var turn = 0
  private(set) var readAt = Date.distantPast
  /// When the page showing was read, when it is the one kept on the phone because the server could not be reached.
  private(set) var offlineSince: Date?
  /// Each class's page as last read, for offline.
  let lastPages: LastPages
  /// Reminders, the icon's number and the widgets.
  let outside: Outside
  private var reading = false
  /// Counts the times what is in was asked for, so an older answer never covers a newer one.
  private var asks = 0

  init(
    live: any StudentServer = LiveServer(), store: any SessionStore = Keychain<SignedIn>(), outbox: Outbox = Outbox(),
    drafts: Drafts = Drafts(), quizWaiting: Drafts = Drafts(folder: Drafts.quizzes), device: UserDefaults = .standard,
    shelf: Shelf = Shelf(), lastPages: LastPages = LastPages(), outside: Outside = Outside(),
    takes: KeptTakes = KeptTakes()
  ) {
    self.takes = takes
    (self.lastPages, self.outside) = (lastPages, outside)
    (self.live, self.store, self.outbox, self.drafts, self.device, self.shelf) = (
      live, store, outbox, drafts, device, shelf
    )
    self.quizWaiting = quizWaiting
    server = live
    place = .opening
    readKept()
  }

  /// Who is signed in, as the phone keeps it. With no one, nothing of a student stays on it.
  @discardableResult func readKept() -> Kept<SignedIn> {
    // The Keychain first: it says whether the phone is locked, and settings read while it was look empty after that.
    let found = store.look()
    let over = device.bool(forKey: Self.overKey)
    if over { forget() }
    let kept = over ? .nothing : found
    isLocked = !kept.isKnown
    switch kept {
    case .found(let me): signedIn = me
    case .locked: break
    // Nothing says when it can be: the student may ask again, or sign out.
    case .unreadable: place = .unreached
    case .nothing:
      outbox.empty()
      drafts.empty()
      quizWaiting.empty()
      Bulletins.forget(device)
      shelf.forget()
      lastPages.empty()
      outside.forget()
      place = .start
    }
    return kept
  }

  /// Reflect on Feedback as the student left it (Session.reflecting).
  @ObservationIgnored var typedReflections: [String: Reflecting] = [:]

  var page: ClassPage? { if case .page(let page) = place { page } else { nil } }
  var firstName: String { page?.reply.student.first_name ?? "" }
  var token: String? { signedIn?.token }

  // MARK: Signing in and out

  /// A card passed its check: a new session, or a class that joined this one (then there is no new token).
  func start(_ reply: VerifyReply) async {
    guard let token = reply.session_token ?? signedIn?.token else { return leave(Refusal().words) }
    await open(SignedIn(token: token, enrollment: reply.enrollment_id))
  }

  /// Demo Mode always has Work to Revise: the lab asked for again and How Vaccines Work's revision back, so nothing a
  /// student can meet is hidden behind a switch (Colin, Dec 19).
  func startDemo(check: String = "identity") {
    (demo, demoRecording) = (.proficiency, .none)
    server = DemoServer(revising: true, check: check)
  }

  /// Changes the sample: its grading, or its recording. What was handed in starts over.
  func setDemo(_ grading: DemoClass.Grading, recording: DemoClass.RecSample? = nil) async {
    guard let signedIn, let page, demo != nil else { return }
    (demo, demoRecording) = (grading, recording ?? demoRecording)
    server = DemoServer(
      grading: grading, revising: true, keeping: page.reply.classes.map(\.enrollment_id), recording: demoRecording)
    await open(signedIn, staying: true)
  }

  func signOut() {
    if let token { tellServer(token) }
    if demo == nil { outbox.empty() }
    leave(nil)
  }

  func leaveDemo() { if signedIn == nil { leave(nil) } }

  private func tellServer(_ token: String) {
    let server = server
    Task { try? await server.done(session: token) }
  }

  private func leave(_ words: String?) {
    turn += 1
    isLocked = false
    if demo == nil {
      forget()
      drafts.empty()
      quizWaiting.empty()
      Bulletins.forget(device)
      lastPages.empty()
    }
    outside.forget()
    takes.signedOut()
    handIns?.stop()
    handIns = nil
    shelf.forget()
    bulletins = nil
    reflections?.stop()
    reflections = nil
    quizzes?.stop()
    quizzes = nil
    demo = nil
    server = live
    signedIn = nil
    handouts = nil
    opened = []
    (bringUp, reading, everyClass) = (nil, false, false)
    section = .assignments
    message = words
    place = .start
  }

  // MARK: The page

  func switchClass(to enrollment: String) async {
    everyClass = false
    guard let token, enrollment != signedIn?.enrollment else { return }
    await open(SignedIn(token: token, enrollment: enrollment))
  }

  private func load(_ next: SignedIn, staying: Bool) async {
    turn += 1
    let mine = turn
    signedIn = next
    takes.use(server, next)
    handouts = Handouts(server: server, signedIn: next)
    // A refusal from this sign-in's parts ends it, unless another sign-in has come since.
    let ended: (Refusal) -> Void = { [weak self] refusal in
      if let self, mine == turn { end(refusal) }
    }
    let live = demo == nil
    handIns = HandIns(server: server, me: next, outbox: live ? outbox : nil, ended: ended) { [weak self] in
      await self?.askWhatIsIn()
    }
    let bulletins = Bulletins(server: server, me: next, device: live ? device : nil, ended: ended)
    self.bulletins = bulletins
    let reflections = Reflections(server: server, me: next, drafts: live ? drafts : nil, ended: ended)
    self.reflections = reflections
    quizzes?.stop()
    let quizzes = Quizzes(server: server, me: next, waiting: live ? quizWaiting : nil, ended: ended)
    self.quizzes = quizzes
    let recordings = Recordings(session: self)
    self.recordings = recordings
    if demo == nil { keep(next) }
    message = nil
    reading = false
    if !staying {
      section = .assignments
      bringUp = nil
      place = .opening
    }
    Task { await readOutside(bulletins, reflections) }
    Task { await quizzes.read() }
    Task { await recordings.read() }
    async let isIn = whatIsIn(server, next)
    do throws(Refusal) {
      let reply = try await server.page(next)
      let got = await isIn
      // The bulletins are waited for a second at most: a class that has any opens on them.
      for _ in 0..<20 where bulletins.list == nil && !bulletins.failed { try? await Task.sleep(for: .milliseconds(50)) }
      guard mine == turn else { return }
      if !staying, bulletins.list?.isEmpty == false { section = .bulletins }
      try show(reply, got)
      handIns?.pickUp()
      await pickUpShared()
    } catch {
      guard mine == turn else { return }
      if error.endsSession { end(error) } else { showKept(next) }
    }
  }

  /// The server could not be reached: the page kept on the phone, else the card's way back in.
  private func showKept(_ me: SignedIn) {
    if demo == nil, let kept = lastPages.read(me.enrollment) {
      try? show(kept.page, kept.isIn, asOf: kept.at)
    } else {
      place = .unreached
    }
  }

  /// Back online, or the app came back: what did not land goes again.
  func tryAgain() {
    handIns?.tryAgain()
    bulletins?.tryAgain()
    quizzes?.tryAgain()
    if offlineSince != nil { Task { await lookAgain(force: true) } }
  }

  /// What each piece takes and what is in. The page still opens without it, and it is asked for again at the next look.
  nonisolated func whatIsIn(_ server: any StudentServer, _ me: SignedIn) async -> WhatIsIn {
    async let work = try? server.work(me)
    async let feedback = try? server.feedback(me)
    async let groups = try? server.groupWork(me)
    return await WhatIsIn(work: work, feedback: feedback, groups: groups)
  }

  /// Work went in, or was taken back.
  func askWhatIsIn() async {
    guard let signedIn else { return }
    let mine = turn
    asks += 1
    let ask = asks
    let got = await whatIsIn(server, signedIn)
    guard mine == turn, ask == asks, let page else { return }
    place = .page(ClassPage(reply: page.reply, today: .today, isIn: got.or(page.isIn)))
    await showOutside()
  }

  /// What is in, changed here once the server took a change (a reflection sent), without asking again. Dropped when
  /// the student signed out or switched class meanwhile.
  func change(for me: SignedIn, _ edit: (inout WhatIsIn) -> Void) {
    guard me == signedIn, let page, page.enrollment == me.enrollment else { return }
    var isIn = page.isIn
    edit(&isIn)
    place = .page(ClassPage(reply: page.reply, today: page.today, isIn: isIn))
    Task { await showOutside() }
  }

  /// A reply with no results cannot be drawn: the app works out no grade.
  /// `asOf`: when the page kept on the phone was read, shown because the server could not be reached.
  private func show(_ reply: PageReply, _ got: WhatIsIn, asOf: Date? = nil) throws(Refusal) {
    guard reply.results != nil else { throw Refusal() }
    let before = page?.enrollment == reply.student.enrollment_id ? page : nil
    place = .page(ClassPage(reply: reply, today: .today, isIn: got.or(before?.isIn ?? WhatIsIn())))
    offlineSince = asOf
    readAt = page?.work == nil || asOf != nil ? .distantPast : Date()
    if asOf == nil, demo == nil, let page { lastPages.keep(reply, page.isIn) }
    quizzes?.returned = page?.pieces.filter { $0.stand == .back }.map(\.id) ?? []
    if let page { shelf.set(page.shareable, for: page.enrollment) }
    Task { await showOutside() }
  }

  func end(_ refusal: Refusal) {
    if refusal.code != "signed_out", let token { tellServer(token) }
    leave(refusal.pageWords)
  }

  // MARK: What is new

  /// A blue dot: it came back and the student has not opened it.
  func isNew(_ piece: Piece) -> Bool {
    piece.stand == .back && piece.result.unseen && !piece.result.result.text.isEmpty && !opened.contains(piece.id)
  }
  var newCount: Int { page?.listed.filter(isNew).count ?? 0 }

  /// The student opened a piece's feedback. The teacher sees that they did.
  func open(_ piece: Piece) {
    guard let signedIn, piece.result.unseen, opened.insert(piece.id).inserted else { return }
    let server = server
    Task { try? await server.seen([piece.id], signedIn) }
    Task { await showOutside() }
  }
}

extension Session {
  /// Set while a sign-in that is over is still in the Keychain, which couldn't let go of it: it is no one's.
  private static let overKey = "signed-out"

  private func forget() { device.set(!store.forget(), forKey: Self.overKey) }

  private func keep(_ me: SignedIn) {
    store.write(me)
    if device.bool(forKey: Self.overKey), store.look() == .found(me) { device.removeObject(forKey: Self.overKey) }
  }

  private func open(_ next: SignedIn, staying: Bool = false) async {
    let mine = Task { await load(next, staying: staying) }
    opening = mine
    await mine.value
    if opening == mine { opening = nil }
  }

  /// Reads who is signed in, if the phone couldn't say before. If it couldn't keep them, as when the card's answer came
  /// as it locked, they are kept now.
  func unlocked() {
    if isLocked {
      readKept()
    } else if demo == nil, let signedIn, store.look() != .found(signedIn) {
      keep(signedIn)
    }
  }

  /// The app is on screen, the phone was unlocked, or Try Again: with someone signed in and no page open, theirs is
  /// opened. Asked for twice at once, it opens once and both wait.
  func resume() async {
    unlocked()
    if let opening { return await opening.value }
    if let signedIn, page == nil { return await open(signedIn) }
  }

  /// Asks again when the student looks back and what is there is older than 20 seconds (s/page-reread.ts). A call that
  /// fails changes nothing and says nothing.
  func lookAgain(now: Date = Date(), force: Bool = false) async {
    guard let signedIn, page != nil, demo == nil, !reading, force || now.timeIntervalSince(readAt) > 20 else { return }
    let mine = turn
    reading = true
    if let bulletins {
      Task {
        await bulletins.read(olderThan: 5)
        await showOutside()
      }
    }
    if let reflections {
      Task {
        await reflections.read(olderThan: 5)
        await showOutside()
      }
    }
    if let quizzes { Task { await quizzes.read() } }
    asks += 1
    let ask = asks
    async let isIn = whatIsIn(server, signedIn)
    let answer: Result<PageReply, Refusal>
    do throws(Refusal) { answer = .success(try await server.page(signedIn)) } catch { answer = .failure(error) }
    let got = await isIn
    guard mine == turn else { return }
    reading = false
    switch answer {
    case .success(let reply): try? show(reply, ask == asks ? got : WhatIsIn())
    case .failure(let refusal): if refusal.endsSession { end(refusal) }
    }
  }
}
