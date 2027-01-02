import Foundation
import FullVisionKit
import StudentAPI
import Testing

@testable import StudentApp

private let poster = "Disease Research Poster"

/// A save: an app too old to work shows only Update FullVision. Work handed in, answers and a recording that wait are
/// still on the phone, and go once it works again. Nothing that only the open app has is taken off the screen.
@MainActor @Suite final class OldVersionTests {
  private let server = FakeServer(), store = FakeStore()
  private let outbox = Outbox(folder: folder()), takes = KeptTakesTests.takes()
  private let drafts = Drafts(folder: folder()), quizWaiting = Drafts(folder: folder())
  private let words = UUID().uuidString
  private var answer: Data?

  private static func folder() -> URL { .temporaryDirectory.appending(path: "Old-" + UUID().uuidString) }
  private func lowest(_ version: String) {
    answer = Data(#"{"student": {"lowest": "\#(version)", "page": null}}"#.utf8)
  }

  private func start() -> Session {
    Session(
      live: server, store: store, outbox: outbox, drafts: drafts, quizWaiting: quizWaiting,
      device: UserDefaults(suiteName: UUID().uuidString)!, shelf: Shelf(folder: Self.folder()),
      lastPages: LastPages(drafts: Drafts(folder: Self.folder())), outside: Outside(folder: Self.folder()),
      takes: takes, versions: { [unowned self] in answer })
  }

  /// A student signed in, their page open.
  private func signedIn() async throws -> (Session, SignedIn) {
    let me = SignedIn(token: "demo", enrollment: try await server.verify("P3R8WDK4", Proof()).enrollment_id)
    store.kept = me
    let session = start()
    await session.resume()
    return (session, me)
  }

  private func handIn(_ session: Session, pages: Int) async throws -> HandIn {
    session.handIns?.open(try #require(session.page?.pieces.first { $0.title == poster }), .new)
    let handIn = try #require(session.handIns?.showing)
    await handIn.add((0..<pages).map { picture(CGFloat(100 + $0), 100) })
    return handIn
  }

  @Test func whatIsUnsentWaitsBehindTheUpdateScreen() async throws {
    let (session, me) = try await signedIn()
    await server.refuse("finish", "network")
    await server.refuse("put-piece", "network")
    let handIn = try await handIn(session, pages: 2)
    handIn.note = words
    await handIn.go()
    #expect(handIn.step == .waiting)
    session.handIns?.showing = nil
    let begun = try #require(session.reflections?.rows("open").first).id
    drafts.keep(["q": Answer.text(words)], me.enrollment, begun)
    quizWaiting.keep(["q": Answer.text(words)], me.enrollment, "quiz")
    let take = try #require(takes.begin("another piece", mime: Take.mime))
    takes.add(Segmenter.Piece(seq: 0, data: Data(words.utf8), ms: 10_000), to: take)

    lowest("99")
    await session.checkVersion()
    #expect(session.mustUpdate != nil && session.page == nil)
    // There is a connection again, and the app comes on screen, is woken and is opened by a link. It sends nothing.
    await server.refuse("finish", nil)
    await server.refuse("put-piece", nil)
    let asked = await server.asked.count
    session.tryAgain()
    await session.resume()
    await session.lookAgain(force: true)
    await session.refreshInBackground()
    await session.follow(URL(string: "fullvision://bulletins")!)
    try await Task.sleep(for: .milliseconds(300))
    #expect(await server.asked.count == asked)
    #expect(session.mustUpdate != nil && session.page == nil)
    // All of it is on the phone, as the updated app would read it.
    #expect(store.kept == me)
    #expect(outbox.waiting(me.enrollment).map(\.0.note) == [words])
    #expect(outbox.waiting(me.enrollment).first?.1.count == 2)
    #expect(drafts.read(me.enrollment, begun) == ["q": .text(words)])
    #expect(quizWaiting.read(me.enrollment, "quiz") == ["q": .text(words)])
    #expect(try Data(contentsOf: #require(takes.whole(take))) == Data(words.utf8))

    lowest("0")
    await session.checkVersion()
    #expect(session.mustUpdate == nil && session.page?.enrollment == me.enrollment)
    try await until { self.outbox.isEmpty }
    #expect(await server.sent.last?.note == words)
    #expect(session.page?.pieces.first { $0.title == poster }?.stand == .handedIn)
    await takes.settle(take)
    #expect(await server.takesHeld()[take]?.landed.count == 1)
  }

  @Test func workOnlyTheOpenAppHasStaysOnTheScreen() async throws {
    let (session, _) = try await signedIn()
    let handIn = try await handIn(session, pages: 1)
    lowest("99")
    await session.checkVersion()
    #expect(session.mustUpdate == nil && session.handIns?.showing === handIn && handIn.pages.count == 1)
    session.handIns?.showing = nil
    await session.checkVersion()
    #expect(session.mustUpdate == nil && handIn.pages.count == 1)
    await handIn.go()
    #expect(await server.sent.count == 1)
    let typed = session.reflecting("a piece")
    typed.set(.plan, words)
    await session.checkVersion()
    #expect(session.mustUpdate == nil && session.reflecting("a piece").text(.plan) == words)
    typed.set(.plan, "")
    await session.checkVersion()
    #expect(session.mustUpdate != nil)
  }

  @Test func withNoAnswerItOpensAsUsual() async throws {
    let (session, me) = try await signedIn()
    for each in [nil, "<html>", #"{"teacher": {"lowest": "99"}}"#] {
      answer = each.map { Data($0.utf8) }
      await session.checkVersion()
      #expect(session.mustUpdate == nil && session.page?.enrollment == me.enrollment, "\(each ?? "nothing")")
    }
  }

  /// A card that passes its check as the Update screen comes up is not lost.
  @Test func aSignInMeanwhileIsKept() async throws {
    let session = start()
    lowest("99")
    await session.checkVersion()
    var reply = try await server.verify("P3R8WDK4", Proof())
    reply.session_token = "demo"
    await session.start(reply)
    #expect(session.mustUpdate != nil && session.page == nil && store.kept?.enrollment == reply.enrollment_id)
    lowest("0")
    await session.checkVersion()
    #expect(session.page?.enrollment == reply.enrollment_id)
  }
}
