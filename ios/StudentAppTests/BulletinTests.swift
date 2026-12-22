import FullVisionKit
import StudentAPI
import Testing
import UIKit

@testable import StudentApp

@MainActor @Suite struct BulletinTests {
  private let server = FakeServer(), store = FakeStore()
  private let device = UserDefaults(suiteName: UUID().uuidString)!

  private func signIn() async -> Session {
    let session = Session(live: server, store: store, device: device)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    return session
  }
  private func bulletin(_ id: String, kind: String = "announcement", posted: String, until: String? = nil) -> Bulletin {
    Bulletin(
      id: id, kind: kind, body: id, pinned: kind == "reminder", pinned_until: until, reactions_on: false,
      posted_at: posted, files: [])
  }

  @Test func aClassWithBulletinsOpensOnThemAndOneWithoutOnAssignments() async throws {
    let session = await signIn()
    #expect(session.section == .bulletins && session.bulletins?.newCount == 2)
    let entry = CardEntry(adding: true)
    entry.typed = "P3R8WDK5"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    #expect(session.page?.name == "Humanities 8" && session.section == .assignments)
    #expect(session.bulletins?.list?.isEmpty == true && session.bulletins?.newCount(in: "7e570000") == 0)
    let first = try #require(session.page?.reply.classes.first?.enrollment_id)
    #expect(session.bulletins?.newCount(in: first) == 2)
  }

  @Test func thePageOpensWithoutBulletinsThatDoNotCome() async throws {
    await server.refuse("bulletins", "network")
    let session = await signIn()
    let bulletins = try #require(session.bulletins)
    #expect(session.page != nil && session.section == .assignments && bulletins.failed && bulletins.list == nil)
    await server.refuse("bulletins", nil)
    await bulletins.read()
    #expect(bulletins.list?.count == 4 && !bulletins.failed)
    await server.refuse("bulletins", "network")
    await bulletins.read()
    #expect(bulletins.list?.count == 4 && !bulletins.failed)
  }

  @Test func theFeedHasItsDaysAndOneNewLineThatStays() async throws {
    let bulletins = try #require(await signIn().bulletins)
    #expect(bulletins.feed().map(\.startsNew) == [false, false, true, false])
    #expect(bulletins.feed().map(\.day).suffix(3) == ["Yesterday", "Today", nil])
    for bulletin in bulletins.list ?? [] { bulletins.saw(bulletin) }
    await bulletins.read()
    #expect(bulletins.newCount == 0 && bulletins.feed().map(\.startsNew) == [false, false, true, false])
    let today = Day("2027-01-02")!
    #expect(
      ["2027-01-02", "2027-01-01", "2026-12-29", "2026-12-26"].map { Bulletins.heading(Day($0)!, today) } == [
        "Today", "Yesterday", "Tuesday", "Sat, Dec 26, 2026",
      ])
  }

  /// 12:03 AM, and 9:00 AM.
  @Test func aSampleFromLaterTodayIsTodaysEvenJustAfterMidnight() throws {
    let night = try #require(Day.moment("2026-12-22T00:03:00-07:00"))
    #expect(DemoServer.latestPost(now: night) == Day.moment("2026-12-22T00:00:00-07:00"))
    let morning = try #require(Day.moment("2026-12-22T09:00:00-07:00"))
    #expect(DemoServer.latestPost(now: morning) == Day.moment("2026-12-22T08:55:00-07:00"))
  }

  @Test func seenIsToldOnceTogetherAndAgainWhenItDidNotLand() async throws {
    let bulletins = try #require(await signIn().bulletins)
    await server.refuse("bulletin-seen", "network")
    let list = try #require(bulletins.list)
    for bulletin in list + list { bulletins.saw(bulletin) }
    #expect(bulletins.newCount == 0)
    try await until { await server.told.count == 1 }
    let unseen = list.suffix(2).map(\.id).sorted()
    #expect(await server.told == [unseen])
    await server.refuse("bulletin-seen", nil)
    try await Task.sleep(for: .milliseconds(20))
    bulletins.tryAgain()
    try await until { await server.told.count == 2 }
    #expect(await server.told == [unseen, unseen])
    await bulletins.read()
    bulletins.tryAgain()
    try await Task.sleep(for: .milliseconds(30))
    #expect(await server.told.count == 2 && bulletins.list?.allSatisfy { $0.seen_at != nil } == true)
  }

  @Test func oneReactionIsChosenChangedAndTakenBack() async throws {
    let bulletins = try #require(await signIn().bulletins)
    let last = { bulletins.list!.last! }
    bulletins.react(.thumbsUp, to: last())
    #expect(bulletins.reaction(to: last()) == .thumbsUp)
    bulletins.react(.heart, to: last())
    try await until { last().reaction == "heart" }
    #expect(await server.words.last == "heart" && bulletins.reaction(to: last()) == .heart)
    await server.refuse("bulletin-react", "network")
    bulletins.react(.heart, to: last())
    try await until { await server.words.last == .some(nil) }
    #expect(bulletins.reaction(to: last()) == nil && last().reaction == "heart")
    await server.refuse("bulletin-react", nil)
    await bulletins.read()
    try await until { last().reaction == nil }
    #expect(last().reaction == nil && bulletins.reaction(to: last()) == nil)
    await server.refuse("bulletin-react", "reactions_off")
    bulletins.react(.question, to: last())
    try await until { bulletins.reaction(to: last()) == nil }
    #expect(bulletins.reaction(to: last()) == nil)
    // Got It or Done, kept before Messages' six, is a thumbs up.
    #expect(Tapback(word: "got_it") == .thumbsUp && Tapback(word: "done") == .thumbsUp && Tapback(word: "x") == nil)
  }

  @Test func theReminderWhoseDayIsSoonestIsHeldUntilItIsHiddenAndSignOutForgetsThat() async throws {
    await server.post(bulletin("later", kind: "reminder", posted: "2026-12-01T17:00:00Z", until: "2099-01-02"))
    await server.post(bulletin("no day", kind: "reminder", posted: "2026-12-02T17:00:00Z"))
    await server.post(bulletin("a poll", kind: "poll", posted: "2026-12-02T17:00:00Z"))
    let session = await signIn()
    let bulletins = try #require(session.bulletins)
    #expect(bulletins.list?.contains { $0.kind == "poll" } == false)
    var shown: [String] = []
    while let reminder = bulletins.reminder {
      shown.append(reminder.id)
      bulletins.hide(reminder)
    }
    #expect(shown.count == 3 && shown.suffix(2) == ["later", "no day"])
    let again = Session(live: server, store: store, device: device)
    await again.resume()
    #expect(again.bulletins?.reminder == nil && again.bulletins?.list != nil)
    again.signOut()
    #expect(await signIn().bulletins?.reminder != nil)
  }

  @Test func aSessionThatIsOverEndsFromHereButOneBulletinGoneDoesNot() async throws {
    let session = await signIn()
    let bulletins = try #require(session.bulletins)
    await server.refuse("bulletin-react", "not_found")
    bulletins.react(.heart, to: bulletins.list!.last!)
    try await until { bulletins.reaction(to: bulletins.list!.last!) == nil }
    #expect(session.page != nil)
    await server.refuse("bulletins", "card_stopped")
    await bulletins.read()
    #expect(session.page == nil && session.bulletins == nil && session.message == Refusal(code: "card_stopped").words)
  }

  @Test func aFilesPagesMakeOnePDFOrNone() async throws {
    let bulletins = try #require(await signIn().bulletins)
    let picture = UIGraphicsImageRenderer(size: CGSize(width: 85, height: 110)).jpegData(withCompressionQuality: 0.8) {
      _ in
    }
    await server.keep([picture, nil])
    #expect(await bulletins.pages.pdf("f") == nil)
    await server.keep([picture, picture])
    let pdf = try #require(
      await SharedPages(
        fetch: { try await server.file($0) },
        ask: { _ in (try? await server.bulletinPages("f", .init(token: "", enrollment: ""))) ?? [] }
      ).pdf("f"))
    #expect(CGDataProvider(data: pdf as CFData).flatMap(CGPDFDocument.init)?.numberOfPages == 2)
    #expect(await bulletins.pages.preview("f", 0) != nil)
  }
}
