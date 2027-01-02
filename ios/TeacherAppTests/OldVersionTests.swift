import Foundation
import FullVisionKit
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// A save: an app too old to work shows only Update FullVision, and the work it hasn't sent is there, and sent, once it
/// works again. With no answer about versions it opens as usual.
@MainActor @Suite(.serialized, .noInternet)
final class OldVersionTests {
  private final class Keeper: SessionKeeper, @unchecked Sendable {
    let kept: KeptSession
    init(_ kept: KeptSession) { self.kept = kept }
    func look() -> KeptSession { kept }
    func write(_ session: TeacherSession?) { Issue.record("The sign-in was touched") }
  }

  private let session = TeacherSession(
    answer: Data(#"{"access_token":"a","refresh_token":"r","user":{"id":"t","email":"t@example.ca"}}"#.utf8))!
  private let settings = UserDefaults(suiteName: UUID().uuidString)!
  private let folder = URL.temporaryDirectory.appending(path: "Old-\(UUID().uuidString)")
  private var url: URL { folder.appending(path: "store.sqlite") }
  private let mark = UUID().uuidString
  private var answer: Data?

  /// A teacher is signed in, and a mark waits to be sent.
  init() throws {
    let store = try #require(Store(url: url))
    #expect(store.set("waiting", mark))
  }
  deinit { try? FileManager.default.removeItem(at: folder) }

  private func lowest(_ version: String) {
    answer = Data(#"{"teacher": {"lowest": "\#(version)", "page": "https://apps.apple.com/app/id1"}}"#.utf8)
  }

  private func start() -> AppStart {
    AppStart(
      account: { [session, settings] in Account(keeper: Keeper(.found(session)), defaults: settings) },
      store: { [url] in Store(url: url) }, isUnlocked: { true }, versions: { [unowned self] in answer })
  }

  @Test func whatIsUnsentWaitsBehindTheUpdateScreen() async throws {
    let app = start()
    let typed = UUID().uuidString
    let store = try #require(app.teacher?.store)
    app.teacher?.saveTyped["grader"] = { #expect(store.set("typed", typed)) }
    lowest("99")
    await app.checkVersion()
    #expect(app.mustUpdate?.page?.absoluteString == "https://apps.apple.com/app/id1")
    // On screen again, it still can't be got past.
    app.open()
    #expect(app.teacher == nil)
    // Read by another, as the updated app would.
    #expect(Store(url: url)?.get("waiting") == mark)
    #expect(Store(url: url)?.get("typed") == typed)
    lowest("0")
    await app.checkVersion()
    #expect(app.mustUpdate == nil)
    #expect(app.teacher?.account.state == .signedIn(session))
    #expect(app.teacher?.store.get("waiting") == mark)
    #expect(app.teacher?.store.get("typed") == typed)
  }

  @Test func withNoAnswerItOpensAsUsual() async {
    let app = start()
    for each in [nil, "", "<html>", "{}", #"{"teacher": {"lowest": "soon"}}"#, #"{"student": {"lowest": "99"}}"#] {
      answer = each.map { Data($0.utf8) }
      await app.checkVersion()
      #expect(app.mustUpdate == nil && app.teacher?.store.get("waiting") == mark, "\(each ?? "nothing")")
    }
  }

  @Test(arguments: [
    ("1.9", "1.10", true), ("1.10", "1.9", false), ("1.2", "1.2.0", false), ("1.2", "1.2.1", true), ("0.1", "0", false),
  ])
  func onlyALowerVersionIsTooOld(mine: String, lowest: String, isTooOld: Bool) {
    let answer = Data(#"{"teacher": {"lowest": "\#(lowest)"}}"#.utf8)
    #expect((AppVersion.tooOld(answer, app: "teacher", mine: mine) != nil) == isTooOld)
  }
}
