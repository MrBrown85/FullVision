import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// What a sign-in that ended by itself left on this phone goes once its teacher hasn't been signed in here for 30 days, and
/// nothing goes before that, or by a clock that is wrong (docs/decisions/2026-12-30-kept-work-goes-after-30-days.md). The
/// web's are e2e-saves/kept-too-long.spec.js.
@MainActor @Suite(.serialized, .noInternet)
final class KeptWorkTests {
  private final class Keeper: SessionKeeper, @unchecked Sendable {
    var kept: KeptSession
    init(_ kept: KeptSession) { self.kept = kept }
    func look() -> KeptSession { kept }
    func write(_ session: TeacherSession?) { kept = session.map { .found($0) } ?? .nothing }
  }

  private static let teacher = "aaaaaaaa-0000-4000-8000-00000000000a"
  private static let day: TimeInterval = 86_400
  private let keeper = Keeper(.nothing)
  private let settings = UserDefaults(suiteName: UUID().uuidString)!
  private let store = Store(
    url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
  private var waiting: String { "fullvision \(Self.teacher) waiting" }

  /// A mark and a photo wait to be sent, and the sign-in kept here has run out.
  init() throws {
    keeper.kept = .found(try Self.session(seconds: -10))
    let change = #"{"id":"c1","classId":"k1","madeAt":1,"edits":[]}"#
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

  private static func answer(_ seconds: Int) -> String {
    """
    {"access_token":"a","refresh_token":"r","expires_in":\(seconds),"user":{"id":"\(teacher)","email":"t@example.ca"}}
    """
  }

  private var isAllHere: Bool { store.rows(in: waiting)?.contains("c1") == true && store.waiting().contains("f1") }
  private var isAllGone: Bool { store.rows(in: waiting) == "[]" && store.waiting() == "[]" }

  /// The server has said the sign-in is over, and the app has known it for so many `days`: nil, it has noted no day.
  private func away(_ days: Double?) {
    settings.set(Self.teacher, forKey: "teacher-ended")
    settings.set(days.map { Date(timeIntervalSinceNow: -$0 * Self.day) }, forKey: "teacher-away-since")
  }

  /// The app opened, by which time it has looked.
  @discardableResult
  private func open(_ server: Wire.Server) async -> Teacher {
    Wire.server.set(server)
    let wires = URLSessionConfiguration.ephemeral
    wires.protocolClasses = [Wire.self]
    let account = Account(keeper: keeper, defaults: settings, server: URLSession(configuration: wires)) { _ in nil }
    let teacher = Teacher(account: account, store: store)
    await teacher.openOnce()
    return teacher
  }

  private var awaySince: Date? { settings.object(forKey: "teacher-away-since") as? Date }
  private var isAwayFromToday: Bool { awaySince.map(Calendar.current.isDateInToday) == true }

  @Test func after31DaysItIsAllGoneAndSignInIsUp() async {
    away(31)
    let app = await open(.init(isOver: true))
    #expect(isAllGone)
    #expect(app.phase == .signIn)
    #expect(keeper.kept == .nothing)
  }

  @Test func on30DaysItIsAllHere() async {
    away(30)
    let app = await open(.init(isOver: true))
    #expect(isAllHere)
    #expect(app.account.state != .signedOut)
  }

  /// However long ago they typed their password, nothing says they are away.
  @Test func oneSignedInLosesNothingAndIsNotCounted() async {
    await open(.init())
    #expect(isAllHere)
    #expect(awaySince == nil)
  }

  /// The server ended it while the app was closed, however long that was.
  @Test func oneFoundToHaveEndedCountsFromThatDay() async {
    await open(.init(isOver: true))
    #expect(isAllHere)
    #expect(isAwayFromToday)
  }

  @Test func oneTheServerTakesBackLosesNothingAndIsNotCounted() async {
    away(80)
    await open(.init())
    #expect(isAllHere)
    #expect(awaySince == nil)
    #expect(settings.string(forKey: "teacher-ended") == nil)
  }

  /// Back at the last moment, once all else has said that it goes.
  @Test func theLookJustBeforeTheDeleteFindsThemBack() async {
    away(80)
    let app = await open(.init(isOver: true, takesBackOnceAskedTheDay: true))
    #expect(isAllHere)
    #expect(awaySince == nil)
    #expect(app.account.state != .signedOut)
    #expect(app.phase != .signIn)
  }

  @Test(arguments: [-400.0, -2, 2, 400]) func aPhoneWhoseClockIsWrongDeletesAndNotesNothing(_ days: Double) async {
    away(80)
    let noted = awaySince
    await open(.init(isOver: true, days: days))
    #expect(isAllHere)
    #expect(awaySince == noted)
    away(nil)
    await open(.init(isOver: true, days: days))
    #expect(awaySince == nil)
  }

  @Test func withNoInternetNothingGoes() async {
    away(80)
    await open(.init(isGone: true))
    #expect(isAllHere)
  }

  @Test func inDemoModeNothingGoes() async throws {
    away(80)
    keeper.kept = .nothing
    settings.set(true, forKey: "teacher-demo-mode")
    let app = await open(.init(isOver: true))
    #expect(app.isDemo && app.phase == .open)
    #expect(isAllHere)
  }

  /// FullVision's server, as far as this rule asks it. It keeps no class: every save is told to come back later.
  private final class Wire: URLProtocol, @unchecked Sendable {
    struct Server: Sendable {
      /// The sign-in is over: it gives no new token.
      var isOver = false
      /// Until the app has asked what day it is.
      var takesBackOnceAskedTheDay = false
      /// How far its clock is from the phone's.
      var days = 0.0
      var isGone = false
    }
    static let server = Locked(Server())

    override static func canInit(with request: URLRequest) -> Bool { true }
    override static func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
      var server = Self.server.get()
      if server.takesBackOnceAskedTheDay, request.url?.lastPathComponent == "health" {
        server.isOver = false
        Self.server.set(server)
      }
      guard let url = request.url, !server.isGone else {
        client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
        return
      }
      let ended = (400, #"{"error_code":"refresh_token_not_found","msg":"Refresh Token Not Found"}"#)
      let (status, body) =
        url.lastPathComponent != "token" ? (503, "{}") : server.isOver ? ended : (200, KeptWorkTests.answer(3600))
      let dates = DateFormatter()
      (dates.locale, dates.timeZone) = (Locale(identifier: "en_US_POSIX"), TimeZone(identifier: "GMT"))
      dates.dateFormat = "EEE, dd MMM yyyy HH:mm:ss 'GMT'"
      let now = Date(timeIntervalSinceNow: server.days * KeptWorkTests.day)
      let answer = HTTPURLResponse(
        url: url, statusCode: status, httpVersion: nil, headerFields: ["Date": dates.string(from: now)])!
      client?.urlProtocol(self, didReceive: answer, cacheStoragePolicy: .notAllowed)
      client?.urlProtocol(self, didLoad: Data(body.utf8))
      client?.urlProtocolDidFinishLoading(self)
    }
  }
}
