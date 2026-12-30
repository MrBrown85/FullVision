import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// What a teacher left on this phone goes once they haven't been signed in here for 30 days, and nothing goes before that, or
/// by a clock that is wrong (docs/decisions/2026-12-30-kept-work-goes-after-30-days.md). The days themselves are held by
/// tests/phone-kept-too-long.test.js: here it is that the app asks, and when it may.
@MainActor @Suite(.serialized, .noInternet)
final class KeptWorkTests {
  private final class Keeper: SessionKeeper, @unchecked Sendable {
    var kept: KeptSession
    init(_ kept: KeptSession) { self.kept = kept }
    func look() -> KeptSession { kept }
    func write(_ session: TeacherSession?) { kept = session.map { .found($0) } ?? .nothing }
  }

  private nonisolated static let teacher = "aaaaaaaa-0000-4000-8000-00000000000a"
  private nonisolated static let day: TimeInterval = 86_400
  private let keeper = Keeper(.nothing)
  private let settings = UserDefaults(suiteName: UUID().uuidString)!
  private let store = Store(
    url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
  private var waiting: String { "fullvision \(Self.teacher) waiting" }

  /// A mark and a photo wait to be sent. Nobody is signed in.
  init() throws {
    let edits = #"[{"student":"s1","work":"a1","part":"note","put":"Good"}]"#
    let change = #"{"id":"c1","classId":"k1","madeAt":1,"edits":\#(edits),"shows":\#(edits),"touched":[]}"#
    let row = ["space": waiting, "key": "c1", "value": change]
    let rows = try #require(String(bytes: try JSONEncoder().encode([row]), encoding: .utf8))
    #expect(store.write(rows: rows) == "")
    let photo = store.put(Data("a photo".utf8), type: "image/jpeg")
    let meta = #"{"id":"f1","owner":"fullvision \#(Self.teacher)","file":{"id":"f1","classId":"k1"}}"#
    #expect(store.keep(#"[{"meta":\#(meta),"photo":"\#(photo)","thumb":null}]"#) == "")
    #expect(isAllHere)
  }

  private static func session(seconds: Int) throws -> TeacherSession {
    try #require(TeacherSession(answer: Data(answer(seconds).utf8)))
  }

  private nonisolated static func answer(_ seconds: Int) -> String {
    """
    {"access_token":"a","refresh_token":"r","expires_in":\(seconds),"user":{"id":"\(teacher)","email":"t@example.ca"}}
    """
  }

  private var isAllHere: Bool { store.rows(in: waiting)?.contains("c1") == true && store.waiting().contains("f1") }
  private var isAllGone: Bool { store.rows(in: waiting) == "[]" && store.waiting() == "[]" }

  private static let note = "fullvision \(teacher) away since"
  private var noted: String? { store.get(Self.note) }

  /// The day it was so many `days` ago, as the count writes it.
  private static func date(_ days: Int) throws -> String {
    let calendar = Calendar(identifier: .gregorian)
    let parts = calendar.dateComponents(
      [.year, .month, .day], from: try #require(calendar.date(byAdding: .day, value: -days, to: Date())))
    return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
  }

  private func away(_ days: Int) throws { #expect(store.set(Self.note, try Self.date(days))) }

  private func app(_ server: Wire.Server) -> Teacher {
    Wire.server.set(server)
    let wires = URLSessionConfiguration.ephemeral
    wires.protocolClasses = [Wire.self]
    let account = Account(keeper: keeper, defaults: settings, server: URLSession(configuration: wires)) { _ in nil }
    return Teacher(account: account, store: store)
  }

  @Test func after31DaysItIsAllGoneAtSignIn() async throws {
    try away(31)
    let app = app(.init())
    await app.letOldWorkGo()
    #expect(isAllGone)
    #expect(app.phase == .signIn)
  }

  @Test func on30DaysItIsAllHere() async throws {
    try away(30)
    await app(.init()).letOldWorkGo()
    #expect(isAllHere)
  }

  /// The server ended it while the app was closed, however long that was: the days begin once Sign In is up.
  @Test func oneFoundToHaveEndedIsAskedToSignInAndCountsFromThatDay() async throws {
    keeper.kept = .found(try Self.session(seconds: -10))
    let app = app(.init(isOver: true))
    await app.openOnce()
    for _ in 0..<150 where app.phase != .signIn { try await Task.sleep(for: .milliseconds(100)) }
    #expect(app.phase == .signIn)
    #expect(noted == nil)
    await app.letOldWorkGo()
    #expect(isAllHere)
    #expect(noted == (try Self.date(0)))
  }

  @Test func oneSignedInLosesNothingAndIsNotCounted() async throws {
    try away(80)
    keeper.kept = .found(try Self.session(seconds: 3600))
    let app = app(.init())
    await app.openOnce()
    #expect(app.phase == .open)
    #expect(isAllHere)
    #expect(noted == nil)
  }

  /// They type their password as the app asks whether the phone's clock is right.
  @Test func oneWhoSignsInMeanwhileLosesNothing() async throws {
    try away(80)
    let app = app(.init(clockTakes: 2))
    let asking = Task { await app.letOldWorkGo() }
    try await Task.sleep(for: .milliseconds(300))
    await app.signedIn(try Self.session(seconds: 3600))
    await asking.value
    #expect(app.phase == .open)
    #expect(isAllHere)
  }

  @Test(arguments: [-400.0, -2, 2, 400]) func aPhoneWhoseClockIsWrongDeletesAndNotesNothing(_ days: Double) async throws
  {
    try away(80)
    await app(.init(days: days)).letOldWorkGo()
    #expect(isAllHere)
    #expect(noted == (try Self.date(80)))
    store.remove(Self.note)
    await app(.init(days: days)).letOldWorkGo()
    #expect(noted == nil)
  }

  @Test func withNoInternetNothingGoes() async throws {
    try away(80)
    await app(.init(isGone: true)).letOldWorkGo()
    #expect(isAllHere)
  }

  @Test func inDemoModeNothingGoes() async throws {
    try away(80)
    settings.set(true, forKey: "teacher-demo-mode")
    let app = app(.init())
    await app.openOnce()
    #expect(app.isDemo && app.phase == .open)
    #expect(isAllHere)
  }

  /// FullVision's server, as far as this rule asks it. It has no class, and every save is told to come back later.
  private final class Wire: URLProtocol, @unchecked Sendable {
    struct Server: Sendable {
      /// The sign-in is over: it gives no new token.
      var isOver = false
      /// How far its clock is from the phone's.
      var days = 0.0
      var isGone = false
      /// The seconds it takes to say what day it is.
      var clockTakes = 0.0
    }
    static let server = Locked(Server())

    override static func canInit(with request: URLRequest) -> Bool { true }
    override static func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
      let server = Self.server.get()
      guard let url = request.url, !server.isGone else {
        client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
        return
      }
      let ended = (400, #"{"error_code":"refresh_token_not_found","msg":"Refresh Token Not Found"}"#)
      let (status, body) =
        switch url.lastPathComponent {
        case "token": server.isOver ? ended : (200, KeptWorkTests.answer(3600))
        case "my_classes": (200, "[]")
        case "me": (200, "null")
        default: (503, "{}")
        }
      let dates = DateFormatter()
      (dates.locale, dates.timeZone) = (Locale(identifier: "en_US_POSIX"), TimeZone(identifier: "GMT"))
      dates.dateFormat = "EEE, dd MMM yyyy HH:mm:ss 'GMT'"
      let now = Date(timeIntervalSinceNow: server.days * KeptWorkTests.day)
      let head = HTTPURLResponse(
        url: url, statusCode: status, httpVersion: nil, headerFields: ["Date": dates.string(from: now)])!
      let answer: @Sendable () -> Void = { [self] in
        client?.urlProtocol(self, didReceive: head, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
      }
      guard url.lastPathComponent == "health", server.clockTakes > 0 else { return answer() }
      DispatchQueue.global().asyncAfter(deadline: .now() + server.clockTakes, execute: answer)
    }
  }
}
