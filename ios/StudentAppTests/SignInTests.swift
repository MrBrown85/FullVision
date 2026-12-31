import Foundation
import StudentAPI
import Testing

@testable import StudentApp

@MainActor @Suite struct SignInTests {
  private let server = FakeServer()
  private let store = FakeStore()
  private let pages = LastPages(
    drafts: Drafts(folder: URL.temporaryDirectory.appending(path: "LastPages-" + UUID().uuidString)))

  private func signIn() async -> (Session, CardEntry) {
    let session = Session(live: server, store: store, lastPages: pages)
    let entry = CardEntry(adding: false)
    entry.typed = "p3r8 wdk4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    return (session, entry)
  }
  private func asked(_ text: String) async -> Bool {
    try? await until { await server.asked.contains(text) }
    return await server.asked.contains(text)
  }

  @Test func aCardOpensTheStudentsPageAndOnlyTheTokenAndClassAreKept() async {
    let (session, entry) = await signIn()
    #expect(session.page?.name == "Science 8" && entry.typed == "P3R8-WDK4")
    #expect(store.kept == SignedIn(token: "demo", enrollment: session.page?.enrollment ?? ""))
    // Each once, in this order. The page asks for its lists in the background, at any time.
    let opening = await server.asked.filter { ["card", "verify", "page"].contains(String($0.prefix { $0 != " " })) }
    #expect(opening == ["card P3R8WDK4", "verify P3R8WDK4", "page"])
  }

  @Test func openingTheAppAgainNeedsNoCard() async {
    _ = await signIn()
    let again = Session(live: server, store: store)
    await again.resume()
    #expect(again.page?.name == "Science 8")
  }

  @Test func aQuickYesSendsNothing() async {
    let session = Session(live: server, store: store)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    await entry.confirm(session)
    #expect(entry.message == "Choose your birthday or type your student number.")
    #expect(await server.asked == ["card P3R8WDK4"])
  }

  @Test func aWrongAnswerSaysHowManyTriesAreLeftAndALockedCardGoesBack() async {
    await server.refuse("verify", "wrong_identity", left: 1)
    let (session, entry) = await signIn()
    #expect(
      entry.message?.hasSuffix(
        "1 try left. Another incorrect attempt locks this card, and your teacher must unlock it.") == true)
    #expect(entry.steps == [.check] && session.page == nil && store.kept == nil)
    await server.refuse("verify", "card_locked")
    await entry.confirm(session)
    #expect(entry.steps.isEmpty && entry.message == Refusal(code: "card_locked").words)
  }

  @Test func noInternetKeepsTheStudentSignedIn() async {
    await server.refuse("page", "network")
    let (session, _) = await signIn()
    guard case .unreached = session.place else { Issue.record("not unreached"); return }
    #expect(store.kept != nil)
    await server.refuse("page", nil)
    await session.resume()
    #expect(session.page != nil)
  }

  @Test func withNoInternetTheLastPageReadOpensAndSaysSoUntilItIsReadAgain() async throws {
    let (first, _) = await signIn()
    let read = try #require(first.page)
    let again = Session(live: server, store: store, lastPages: pages)
    await server.refuse("page", "network")
    await again.resume()
    #expect(again.page?.name == read.name && again.page?.pieces.count == read.pieces.count)
    #expect(again.offlineSince != nil)
    #expect(
      ClassPage.line("Block B", offline: Date(timeIntervalSince1970: 86_400 * 200 + 43_200), now: Date())
        == "Block B · Offline, from Jul 20")
    await server.refuse("page", nil)
    await again.lookAgain(force: true)
    #expect(again.offlineSince == nil)
    again.signOut()
    #expect(pages.read(read.enrollment) == nil)
  }

  @Test func aReplyWithNoResultsIsNotDrawn() async {
    await server.leaveOutResults()
    let (session, _) = await signIn()
    guard case .unreached = session.place else { Issue.record("not unreached"); return }
  }

  @Test(arguments: ["signed_out", "card_stopped", "closed", "not_found"])
  func aSessionThatIsOverSignsOutAndSaysWhy(code: String) async {
    let (session, _) = await signIn()
    await server.refuse("page", code)
    await session.lookAgain(force: true)
    #expect(session.page == nil && store.kept == nil)
    #expect(session.message == Refusal(code: code).pageWords)
  }

  @Test func signOutTellsTheServerAndForgets() async {
    let (session, _) = await signIn()
    session.signOut()
    #expect(session.page == nil && store.kept == nil && session.message == nil)
    #expect(await asked("done demo"))
  }

  @Test func anAnswerAfterSignOutIsDropped() async {
    let (session, _) = await signIn()
    await server.hold()
    let reading = Task { await session.lookAgain(force: true) }
    while await server.asked.filter({ $0 == "page" }).count < 2 { await Task.yield() }
    session.signOut()
    await server.release()
    await reading.value
    #expect(session.page == nil)
  }

  @Test func thePageIsReadAgainOnlyWhenItIsOld() async {
    let (session, _) = await signIn()
    await session.lookAgain()
    #expect(await server.asked.filter { $0 == "page" }.count == 1)
    await session.lookAgain(now: Date().addingTimeInterval(21))
    #expect(await server.asked.filter { $0 == "page" }.count == 2)
  }

  @Test func anotherCardJoinsTheSessionAndSwitchClassGoesBack() async throws {
    let (session, _) = await signIn()
    let first = try #require(session.page?.enrollment)
    let entry = CardEntry(adding: true)
    entry.typed = "ABCD2345"
    await entry.open(session)
    entry.by = .number
    entry.number = DemoServer.number
    await entry.confirm(session)
    #expect(session.page?.name == "Humanities 8" && store.kept?.token == "demo")
    #expect(session.page?.reply.classes.count == 2)
    await session.switchClass(to: first)
    #expect(session.page?.name == "Science 8" && store.kept?.enrollment == first)
  }

  @Test func openingFeedbackClearsItsDotAndTellsTheServer() async throws {
    let (session, _) = await signIn()
    let piece = try #require(session.page?.listed.first { session.isNew($0) })
    let before = session.newCount
    session.open(piece)
    #expect(session.newCount == before - 1)
    #expect(await asked("seen"))
  }

  @Test func demoModeSendsAndKeepsNothing() async {
    let session = Session(live: server, store: store)
    session.startDemo()
    let entry = CardEntry(adding: false)
    entry.typed = "anything1"
    await entry.open(session)
    await entry.confirm(session)
    #expect(session.page?.name == "Science 8")
    await session.setDemo(.both)
    #expect(session.page?.learning?.mode == .both)
    session.signOut()
    #expect(store.kept == nil && session.demo == nil)
    #expect(await server.asked.isEmpty)
  }

  @Test func demoModeLocksTheCardAfterFiveWrongTries() async throws {
    let demo = DemoServer()
    for left in [4, 3, 2, 1] {
      await #expect(throws: Refusal(code: "wrong_identity", triesLeft: left)) {
        try await demo.verify("", Proof(studentNumber: "1"))
      }
    }
    await #expect(throws: Refusal(code: "card_locked")) { try await demo.verify("", Proof(studentNumber: "1")) }
    await #expect(throws: Refusal(code: "card_locked")) { try await demo.card("") }
  }

  @Test func aCodeIsReadFromACardsAddressOrTyped() {
    #expect(CardEntry.scanned("https://fullvision.ca/s/#P3R8WDK4") == "P3R8WDK4")
    #expect(CardEntry.scanned("p3r8-wdk4") == "P3R8WDK4")
    #expect(CardEntry.scanned("https://example.com/") == nil)
  }
}
