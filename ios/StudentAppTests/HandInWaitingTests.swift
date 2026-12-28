import FullVisionKit
import Foundation
import Testing

@testable import StudentApp

private let poster = "Disease Research Poster"

/// Work handed in with no connection stays on the device until the server has it, however long that takes.
@MainActor @Suite struct HandInWaitingTests {
  /// Handed in with no connection on a Friday, and the app opened on Monday. The server let go of the first send.
  @Test func workThatWaitedForDaysGoesInByItself() async throws {
    let desk = await HandInDesk()
    await desk.server.refuse("finish", "network")
    let handIn = try await desk.handIn(poster, pages: 2)
    await handIn.go()
    #expect(handIn.step == .waiting)
    let first = try #require(await desk.server.sent.last?.request)
    let job = desk.outbox.folder.appending(path: first).appending(path: "job")
    var kept = try #require(try JSONSerialization.jsonObject(with: Data(contentsOf: job)) as? [String: Any])
    let friday = Date(timeIntervalSinceNow: -3 * 86_400).timeIntervalSinceReferenceDate
    (kept["startedAt"], kept["finishBy"]) = (friday, friday + 7200)
    try JSONSerialization.data(withJSONObject: kept).write(to: job)
    await desk.server.refuse("finish", nil)
    await desk.server.refuse(first, "expired")

    let monday = Session(live: desk.server, store: desk.store, outbox: desk.outbox)
    await monday.resume()
    try await until { monday.handIns?.all.isEmpty == true && desk.outbox.isEmpty }
    #expect(monday.page?.pieces.first { $0.title == poster }?.stand == .handedIn)
    let last = try #require(await desk.server.sent.last)
    #expect(last.request != first && last.pages.count == 2)
  }

  @Test func workTheServerKeepsLettingGoOfStaysOnTheDevice() async throws {
    let desk = await HandInDesk()
    await desk.server.refuse("start", "expired")
    let handIn = try await desk.handIn(poster, pages: 2)
    await handIn.go()
    #expect(handIn.step == .expired)
    #expect(desk.kept.count == 1 && desk.kept[0].1.map(\.jpeg) == handIn.pages.map(\.jpeg))
  }
}
