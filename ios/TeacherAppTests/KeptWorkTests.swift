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

  /// `days` since they were last signed in, and whether the server has said since that it's over.
  private func left(_ days: Double?, hasEnded: Bool = true) {
    settings.set(days.map { Date(timeIntervalSinceNow: -$0 * Self.day) }, forKey: "teacher-last-in")
    settings.set(hasEnded ? Self.teacher : nil, forKey: "teacher-ended")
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

  private var lastIn: Date? { settings.object(forKey: "teacher-last-in") as? Date }
  private var isLastInToday: Bool { lastIn.map(Calendar.current.isDateInToday) == true }

  @Test func after31DaysItIsAllGoneAndSignInIsUp() async {
    left(31)
    let app = await open(.init(isOver: true))
    #expect(isAllGone)
    #expect(app.phase == .signIn)
    #expect(keeper.kept == .nothing)
  }

  @Test func on30DaysItIsAllHere() async {
    left(30)
    let app = await open(.init(isOver: true))
    #expect(isAllHere)
    #expect(app.account.state != .signedOut)
  }

  /// However long ago it was: they never signed out.
  @Test func oneStillSignedInLosesNothingAndIsHereToday() async {
    left(80, hasEnded: false)
    await open(.init())
    #expect(isAllHere)
    #expect(isLastInToday)
  }

  /// The server ended it while the app was closed, and they may have marked with no internet since the last day noted.
  @Test func oneThatIsFoundToHaveEndedCountsFromThatDay() async {
    left(80, hasEnded: false)
    await open(.init(isOver: true))
    #expect(isAllHere)
    #expect(isLastInToday)
    #expect(settings.string(forKey: "teacher-ended") == Self.teacher)
  }

  @Test func theServerTakingThemBackLosesNothing() async {
    left(80)
    await open(.init())
    #expect(isAllHere)
    #expect(isLastInToday)
    #expect(settings.string(forKey: "teacher-ended") == nil)
  }

  @Test func withNoDayNotedItCountsFromToday() async {
    left(nil)
    await open(.init(isOver: true))
    #expect(isAllHere)
    #expect(isLastInToday)
  }

  @Test(arguments: [-400.0, -2, 2, 400]) func aPhoneWhoseClockIsWrongDeletesNothing(_ days: Double) async {
    left(80)
    let noted = lastIn
    await open(.init(isOver: true, days: days))
    #expect(isAllHere)
    #expect(lastIn == noted)
  }

  @Test func withNoInternetNothingGoes() async {
    left(80)
    await open(.init(isGone: true))
    #expect(isAllHere)
  }

  @Test func inDemoModeNothingGoes() async throws {
    left(80)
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
      /// How far its clock is from the phone's.
      var days = 0.0
      var isGone = false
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
