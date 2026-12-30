import Foundation
import FullVisionKit
import StudentAPI
import Testing
import os

@testable import FullVisionKeychain
@testable import StudentApp

/// iOS can start the app while the phone is locked. It waits, and reads the sign-in once the phone is unlocked.
@MainActor @Suite struct LockedPhoneTests {
  private let server = FakeServer(), store = FakeStore()
  private let outbox = Outbox(folder: Self.folder()), takes = KeptTakes(folder: Self.folder())
  private let drafts = Drafts(folder: Self.folder()), quizWaiting = Drafts(folder: Self.folder())
  private let shelf = Shelf(folder: Self.folder()), pages = LastPages(drafts: Drafts(folder: Self.folder()))
  private let widgets = Self.folder()
  private let device = UserDefaults(suiteName: UUID().uuidString)!

  private static func folder() -> URL { .temporaryDirectory.appending(path: "Locked-" + UUID().uuidString) }

  /// The app started afresh on this phone.
  private func start() -> Session {
    Session(
      live: server, store: store, outbox: outbox, drafts: drafts, quizWaiting: quizWaiting, device: device,
      shelf: shelf, lastPages: pages, outside: Outside(folder: widgets), takes: takes)
  }

  /// A student is signed in, with something of each kind kept on the phone. Answers the reflection begun.
  private func used() async throws -> (SignedIn, String) {
    let me = SignedIn(token: "demo", enrollment: try await server.verify("P3R8WDK4", Proof()).enrollment_id)
    store.kept = me
    let begun = try #require(try await server.reflections(me).questionnaires.first { $0.state == "open" }).id
    drafts.keep(["q": Answer.text("Cells")], me.enrollment, begun)
    quizWaiting.keep(["q": Answer.text("Cells")], me.enrollment, "quiz")
    outbox.keep(
      Outbox.Kept(
        request: "r", enrollment: "another class", piece: "p", title: "Lab", way: .new, note: "", draft: nil,
        pages: []), [])
    let piece = Shelf.Piece(
      id: "p", title: "Lab", course: "Science 8", enrollment: me.enrollment, due: "", revise: false, photos: true,
      files: true)
    shelf.set([piece], for: me.enrollment)
    try shelf.put(shelf.tray(), on: piece)
    pages.keep(try await server.page(me), WhatIsIn())
    Glance(enrollment: me.enrollment, course: "Science 8", items: []).write(to: widgets)
    device.set(["b"], forKey: "hiddenReminders")
    return (me, begun)
  }

  /// A second class, its card added to the first one's session.
  private func otherClass() async throws -> VerifyReply {
    var card = try await server.addCard("P3R8WDK5", Proof(), session: "demo")
    card.session_token = "demo"
    return card
  }

  private var kept: [String: Bool] {
    [
      "drafts": !drafts.isEmpty, "quiz answers": !quizWaiting.isEmpty, "waiting work": !outbox.isEmpty,
      "shared": !shelf.pieces().isEmpty, "pages": !pages.drafts.isEmpty, "widgets": !Glance.all(in: widgets).isEmpty,
      "hidden reminders": device.stringArray(forKey: "hiddenReminders") != nil,
    ]
  }

  @Test func startedOnALockedPhoneItWaits() async throws {
    let (me, _) = try await used()
    #expect(kept.filter { !$0.value }.isEmpty)
    store.isLocked = true
    let again = start()
    #expect(kept.filter { !$0.value }.isEmpty)
    await again.refreshInBackground()
    await again.resume()
    #expect(kept.filter { !$0.value }.isEmpty)
    #expect(store.kept == me)
  }

  /// The app updated from one that left only a setting to say it had been opened. Before the first unlock after a restart
  /// that can't be read, and looks unset.
  @Test(arguments: [(false, true), (true, true), (true, false)])
  func anUpdateKeepsTheSignInAndTheWork(_ startsLocked: Bool, _ canReadSettings: Bool) async throws {
    let (me, begun) = try await used()
    let settings = try #require(UserDefaults(suiteName: UUID().uuidString))
    if canReadSettings { settings.set(true, forKey: "opened-before") }
    let phone = OSAllocatedUnfairLock(
      initialState: (isLocked: startsLocked, item: try JSONEncoder().encode(me) as Data?))
    let calls = KeychainCalls(
      find: { _ in
        phone.withLock { now in
          guard now.item != nil else { return (errSecItemNotFound, nil) }
          return now.isLocked ? (errSecInteractionNotAllowed, nil) : (errSecSuccess, now.item)
        }
      }, add: { _ in errSecDuplicateItem }, change: { _, _ in errSecSuccess },
      delete: { _ in
        phone.withLock { $0.item = nil }
        return errSecSuccess
      })
    let session = Session(
      live: server, store: Keychain<SignedIn>(service: "test", folder: Self.folder(), settings: settings, calls: calls),
      outbox: outbox, drafts: drafts, quizWaiting: quizWaiting, device: device, shelf: shelf, lastPages: pages,
      outside: Outside(folder: widgets), takes: takes)
    phone.withLock { $0.isLocked = false }
    await session.resume()
    #expect(phone.withLock { $0.item } != nil)
    #expect(kept.filter { !$0.value }.isEmpty)
    #expect(session.page?.enrollment == me.enrollment)
    #expect(drafts.read(me.enrollment, begun) == ["q": .text("Cells")])
  }

  /// The phone's first unlock comes while the app is starting. Its settings, read just before, look empty from then on.
  @Test func anUnlockWhileTheAppStartsKeepsTheSignInAndTheWork() async throws {
    let (me, begun) = try await used()
    let phone = OSAllocatedUnfairLock(
      initialState: (isLocked: true, item: try JSONEncoder().encode(me) as Data?))
    let calls = KeychainCalls(
      find: { _ in
        phone.withLock { $0.isLocked ? (errSecInteractionNotAllowed, nil) : (errSecSuccess, $0.item) }
      }, add: { _ in errSecDuplicateItem }, change: { _, _ in errSecSuccess },
      delete: { _ in
        phone.withLock { $0.item = nil }
        return errSecSuccess
      })
    let settings = UnlockedOnceRead(phone: phone)
    let session = Session(
      live: server,
      store: Keychain<SignedIn>(service: "test", folder: Self.folder(), settings: settings, calls: calls),
      outbox: outbox, drafts: drafts, quizWaiting: quizWaiting, device: settings, shelf: shelf, lastPages: pages,
      outside: Outside(folder: widgets), takes: takes)
    phone.withLock { $0.isLocked = false }
    await session.resume()
    #expect(phone.withLock { $0.item } != nil)
    #expect(session.page?.enrollment == me.enrollment)
    #expect(drafts.read(me.enrollment, begun) == ["q": .text("Cells")])
    #expect(!outbox.isEmpty)
  }

  @Test func thePageOpensOnceThePhoneIsUnlocked() async throws {
    let (me, begun) = try await used()
    store.isLocked = true
    let again = start()
    await again.resume()
    guard case .opening = again.place else { Issue.record("\(again.place)"); return }
    store.isLocked = false
    await again.resume()
    #expect(again.page?.enrollment == me.enrollment)
    #expect(drafts.read(me.enrollment, begun) == ["q": .text("Cells")])
  }

  /// Woken again by Background Refresh, the phone unlocked since: every class but the open one is read for the widgets.
  @Test func aRefreshOnceThePhoneIsUnlockedReadsForTheWidgets() async throws {
    let (me, _) = try await used()
    Glance(enrollment: try await otherClass().enrollment_id, course: "Stale", items: []).write(to: widgets)
    store.isLocked = true
    let again = start()
    await again.refreshInBackground()
    #expect(Glance.all(in: widgets).contains { $0.course == "Stale" })
    store.isLocked = false
    await again.refreshInBackground()
    #expect(!Glance.all(in: widgets).contains { $0.course == "Stale" })
    #expect(kept.filter { !$0.value }.isEmpty)
    // It has read who is signed in, and opened nothing: that is for when the app is on screen.
    await again.resume()
    #expect(again.page?.enrollment == me.enrollment)
  }

  /// The card's answer comes as the phone locks, and the Keychain can't take it until it is unlocked.
  @Test func aSignInThatComesAsThePhoneLocksIsKeptOnceItIsUnlocked() async throws {
    let session = start()
    store.isLocked = true
    await session.start(try await server.verify("P3R8WDK4", Proof()))
    let me = try #require(session.signedIn)
    #expect(store.kept == nil)
    store.isLocked = false
    await session.resume()
    drafts.keep(["q": Answer.text("Cells")], me.enrollment, "begun")
    #expect(start().signedIn == me)
    #expect(drafts.read(me.enrollment, "begun") == ["q": .text("Cells")])
    // Signed out, it isn't put back.
    session.signOut()
    await session.resume()
    #expect(store.kept == nil)
  }

  @Test func aWidgetTappedFirstOpensItsPiece() async throws {
    let (me, _) = try await used()
    store.isLocked = true
    let again = start()
    await again.resume()
    store.isLocked = false
    await again.follow(Glance.link("p", me.enrollment, "piece"))
    #expect(again.bringUp == "p")
  }

  @Test func aSignInThatCannotBeReadIsAskedForAgain() async throws {
    let (me, begun) = try await used()
    store.isUnreadable = true
    let again = start()
    await again.resume()
    guard case .unreached = again.place else { Issue.record("\(again.place)"); return }
    #expect(kept.filter { !$0.value }.isEmpty)
    #expect(!shelf.waiting(for: me.enrollment).isEmpty)
    store.isUnreadable = false
    await again.resume()
    #expect(again.page?.enrollment == me.enrollment)
    #expect(drafts.read(me.enrollment, begun) == ["q": .text("Cells")])
    #expect(!outbox.isEmpty)
  }

  @Test func signingOutThereNamesWhatIsUnsentThenClearsIt() async throws {
    _ = try await used()
    store.isUnreadable = true
    let again = start()
    await again.resume()
    #expect(
      again.atRisk
        == "Work not yet handed in, answers not yet submitted and quiz answers your teacher has not received"
        + " will be deleted. ")
    again.signOut()
    guard case .start = again.place else { Issue.record("\(again.place)"); return }
    #expect(store.kept == nil)
    #expect(kept.filter(\.value).isEmpty)
    store.isUnreadable = false
    await again.resume()
    guard case .start = again.place else { Issue.record("\(again.place)"); return }
  }

  @Test func aSignInThatCannotBeDeletedIsOverAllTheSame() async throws {
    let (me, _) = try await used()
    (store.isUnreadable, store.isStuck) = (true, true)
    let first = start()
    await first.resume()
    first.signOut()
    #expect(store.kept == me)
    (store.isUnreadable, store.isStuck) = (false, false)
    let again = start()
    await again.resume()
    guard case .start = again.place else { Issue.record("\(again.place)"); return }
    #expect(store.kept == nil)

    // The next sign-in is kept as any other.
    await again.start(try await server.verify("P3R8WDK4", Proof()))
    let next = start()
    await next.resume()
    #expect(next.page != nil)
  }

  // The next sign-in takes the place of one that couldn't be deleted, before the app is started again.
  @Test func aSignInAfterOneThatCannotBeDeletedIsKept() async throws {
    let (old, begun) = try await used()
    let first = start()
    await first.resume()
    store.kept = SignedIn(token: "old", enrollment: old.enrollment)
    store.isStuck = true
    first.signOut()
    #expect(store.kept?.token == "old")
    await first.start(try await server.verify("P3R8WDK4", Proof()))
    let me = try #require(store.kept)
    #expect(me.token == "demo")
    drafts.keep(["q": Answer.text("Cells")], me.enrollment, begun)
    let next = start()
    await next.resume()
    #expect(next.page?.enrollment == me.enrollment)
    #expect(drafts.read(me.enrollment, begun) == ["q": .text("Cells")])
  }

  /// The phone is handed to another student after a sign-out that couldn't delete the first one's sign-in.
  @Test func theNextStudentSeesNothingOfTheLast() async throws {
    let (last, begun) = try await used()
    (store.isUnreadable, store.isStuck) = (true, true)
    let first = start()
    await first.resume()
    first.signOut()
    (store.isUnreadable, store.isStuck) = (false, false)
    let card = try await otherClass()
    let me = SignedIn(token: "demo", enrollment: card.enrollment_id)
    #expect(me.enrollment != last.enrollment)
    let again = start()
    #expect(again.signedIn == nil)
    await again.start(card)
    #expect(store.kept?.enrollment == me.enrollment)
    let next = start()
    await next.resume()
    #expect(next.page?.enrollment == me.enrollment)
    #expect(drafts.read(last.enrollment, begun) == nil && quizWaiting.read(last.enrollment, "quiz") == nil)
    #expect(outbox.isEmpty && pages.read(last.enrollment) == nil && shelf.waiting(for: last.enrollment).isEmpty)
  }

}

extension LockedPhoneTests {
  // The widget's tap and the app coming on screen ask at the same moment.
  @Test func openedByAWidgetThePageIsReadOnceAndThePieceShows() async throws {
    let (me, _) = try await used()
    store.isLocked = true
    let again = start()
    store.isLocked = false
    let before = await server.asked.count { $0 == "page" }
    async let shown: Void = again.resume()
    async let tapped: Void = again.follow(Glance.link("p", me.enrollment, "piece"))
    _ = await (shown, tapped)
    #expect(await server.asked.count { $0 == "page" } == before + 1)
    #expect(again.section == .assignments)
    #expect(again.bringUp == "p")
  }

  // A page that is there and can't be read yet.
  @Test func aWaitingPageIsReadOnceItCanBe() throws {
    let page = WorkPage(jpeg: Data("page".utf8), thumb: Data("thumb".utf8), width: 1, height: 1, from: "camera")
    outbox.keep(
      Outbox.Kept(
        request: "r", enrollment: "e", piece: "p", title: "Lab", way: .new, note: "", draft: nil,
        pages: [.init(id: page.id, width: 1, height: 1, from: "camera", file: nil, isUp: false)]), [page])
    let file = outbox.folder.appending(path: "r").appending(path: page.id.uuidString)
    try FileManager.default.setAttributes([.posixPermissions: 0], ofItemAtPath: file.path)
    #expect(outbox.waiting("e").isEmpty)
    #expect(!outbox.isEmpty)
    try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
    #expect(outbox.waiting("e").first?.1.map(\.jpeg) == [page.jpeg])
    try FileManager.default.removeItem(at: file)
    #expect(outbox.waiting("e").isEmpty)
    #expect(outbox.isEmpty)
  }

  // No one is signed in: the server ended it, or the app was removed and put back.
  @Test func aPhoneWithNoOneSignedInIsCleared() async throws {
    _ = try await used()
    store.kept = nil
    let again = start()
    #expect(kept.filter(\.value).isEmpty)
    guard case .start = again.place else { Issue.record("\(again.place)"); return }
  }

  @Test func signingOutClearsWhatIsTheStudents() async throws {
    _ = try await used()
    let again = start()
    await again.resume()
    again.signOut()
    #expect(store.kept == nil)
    #expect(kept.filter(\.value).isEmpty)
  }
}

/// The settings of a phone that is unlocked for the first time as they are read: they look empty.
private final class UnlockedOnceRead: UserDefaults {
  private let phone: OSAllocatedUnfairLock<(isLocked: Bool, item: Data?)>

  init(phone: OSAllocatedUnfairLock<(isLocked: Bool, item: Data?)>) {
    self.phone = phone
    super.init(suiteName: UUID().uuidString)!
  }

  override func bool(forKey name: String) -> Bool {
    phone.withLock { $0.isLocked = false }
    return false
  }
}
