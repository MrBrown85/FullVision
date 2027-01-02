import Foundation
import StudentAPI
import Testing

@testable import StudentApp

/// A card read by the phone's own Camera: who ends up signed in, and whose page shows.
@MainActor @Suite struct ScannedCardTests {
  private let server = FakeServer()
  private let store = FakeStore()
  private let pages = LastPages(
    drafts: Drafts(folder: URL.temporaryDirectory.appending(path: "LastPages-" + UUID().uuidString)))

  private func signedIn() async -> Session {
    let session = Session(live: server, store: store, lastPages: pages)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    return session
  }
  private func card(_ name: String, _ course: String, _ block: String? = nil) -> CardReply {
    CardReply(
      ok: true, kind: .card, student: .init(first_name: name), course: .init(name: course, block: block),
      check: "identity", also_password: false)
  }

  @Test func onlyACardsOwnAddressIsACard() {
    #expect(Session.card(in: URL(string: "https://fullvision.ca/s/#P3R8WDK4")!) == "P3R8WDK4")
    #expect(Session.card(in: URL(string: "https://fullvision.ca/s#p3r8wdk4")!) == "P3R8WDK4")
    #expect(Session.card(in: URL(string: "https://example.com/s/#P3R8WDK4")!) == nil)
    #expect(Session.card(in: URL(string: "https://fullvision.ca/help/#P3R8WDK4")!) == nil)
    // A questionnaire's slip is six.
    #expect(Session.card(in: URL(string: "https://fullvision.ca/s/#K7M-4QX")!) == nil)
    #expect(Session.card(in: URL(string: "fullvision://bulletins#P3R8WDK4")!) == nil)
  }

  @Test func withNobodySignedInTheCardScreenGetsIt() async {
    let session = Session(live: server, store: store, lastPages: pages)
    await session.scan("P3R8WDK4")
    #expect(session.scanned == .open("P3R8WDK4"))
    #expect(store.kept == nil)
  }

  @Test func aStudentsOwnCardOpensTheirClassAndAsksNothing() async {
    let session = await signedIn()
    let me = store.kept
    let course = session.page!.reply.course
    await server.nextCard(card(session.firstName, course.name, course.block))
    await session.scan("P3R8WDK4")
    #expect(session.scanned == nil && session.page != nil && store.kept == me)
  }

  @Test func theirCardForAnotherClassGoesToAddCard() async {
    let session = await signedIn()
    let me = store.kept
    await server.nextCard(card(session.firstName, "Woodwork 8"))
    await session.scan("ABCD2345")
    #expect(session.scanned == .add("ABCD2345") && store.kept == me)
  }

  /// Two students never share a sign-in (docs/decisions/topics/student-page.md, Signing In and Out, 3).
  @Test func anotherStudentsCardNeverJoinsAndIsAskedAboutFirst() async {
    let session = await signedIn()
    let me = store.kept
    let course = session.page!.reply.course
    await server.nextCard(card("Zephyr", course.name, course.block))
    await session.scan("ABCD2345")
    #expect(session.scanned == .other("ABCD2345", "Zephyr"))
    #expect(store.kept == me && session.page != nil)
    #expect(await !server.asked.contains { $0.hasPrefix("add-card") || $0.hasPrefix("done") })
    session.signOutForScanned()
    #expect(session.scanned == .open("ABCD2345") && store.kept == nil && session.page == nil)
  }

  @Test func aHandInBeingMadeIsNotClosed() async throws {
    let session = await signedIn()
    let me = store.kept
    let piece = try #require(session.page?.pieces.first { $0.takesWork })
    session.handIns?.open(piece, .new)
    let making = try #require(session.handIns?.showing)
    await server.nextCard(card("Zephyr", "Science 8"))
    await session.scan("ABCD2345")
    #expect(session.scanned == nil && session.handIns?.showing === making && store.kept == me)
  }

  @Test func aCardThatWillNotOpenSignsNobodyOut() async {
    let session = await signedIn()
    let me = store.kept
    await server.refuse("card", "card_expired")
    await session.scan("ABCD2345")
    #expect(session.scanned == .refused(Refusal(code: "card_expired").words))
    #expect(store.kept == me && session.page != nil)
  }
}
