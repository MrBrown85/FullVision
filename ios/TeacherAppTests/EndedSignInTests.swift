import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// The server ends a teacher's sign-in, as after a password change. The app puts Sign In up, and what waits on the phone
/// stays there for them alone: sent once when they are back, and never shown to, sent by or deleted for anyone else.
@MainActor @Suite(.serialized, .noInternet)
final class EndedSignInTests {
  private final class Keeper: SessionKeeper, @unchecked Sendable {
    var kept: KeptSession = .nothing
    /// The classes on the phone at the moment the sign-in is taken away.
    var left: String?
    var store: Store?
    var classes = ""
    func look() -> KeptSession { kept }
    func write(_ session: TeacherSession?) {
      if session == nil, left == nil { left = store?.rows(in: classes) }
      kept = session.map { .found($0) } ?? .nothing
    }
  }

  private static let teacher = "aaaaaaaa-0000-4000-8000-00000000000a"
  private static let other = "bbbbbbbb-0000-4000-8000-00000000000b"
  private let keeper = Keeper()
  private let settings = UserDefaults(suiteName: UUID().uuidString)!
  private let store = Store(
    url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
  private let shelf = SharedShelf(folder: FileManager.default.temporaryDirectory.appending(path: UUID().uuidString))
  private var waiting: String { "fullvision \(Self.teacher) waiting" }
  private var isAllHere: Bool { store.rows(in: waiting)?.contains("c1") == true && store.waiting().contains("f1") }

  /// The teacher is signed in, with a change and a photo waiting to be sent.
  init() throws {
    keeper.kept = .found(try Self.session(Self.teacher))
    let edits = #"[{"student":"s1","work":"a1","part":"note","put":"Good"}]"#
    let change = #"{"id":"c1","classId":"k1","madeAt":1,"edits":\#(edits),"shows":\#(edits),"touched":[]}"#
    let row = ["space": waiting, "key": "c1", "value": change]
    let rows = try #require(String(bytes: try JSONEncoder().encode([row]), encoding: .utf8))
    #expect(store.write(rows: rows) == "")
    let photo = store.put(Data("a photo".utf8), type: "image/jpeg")
    let meta = #"{"id":"f1","owner":"fullvision \#(Self.teacher)","file":{"id":"f1","classId":"k1"}}"#
    #expect(store.keep(#"[{"meta":\#(meta),"photo":"\#(photo)","thumb":null}]"#) == "")
    #expect(isAllHere)
    Wire.server.set(.init())
  }

  private static func session(_ teacher: String) throws -> TeacherSession {
    try #require(TeacherSession(answer: Data(answer(teacher).utf8)))
  }

  /// The token says whose it is.
  private nonisolated static func answer(_ teacher: String) -> String {
    """
    {"access_token":"\(teacher)","refresh_token":"\(teacher)","expires_in":3600,
     "user":{"id":"\(teacher)","email":"t@example.ca"}}
    """
  }

  private func app() -> Teacher {
    let wires = URLSessionConfiguration.ephemeral
    wires.protocolClasses = [Wire.self]
    let account = Account(keeper: keeper, defaults: settings, server: URLSession(configuration: wires))
    return Teacher(account: account, store: store, shelf: shelf)
  }

  private func until(_ isSo: () -> Bool) async -> Bool {
    for _ in 0..<150 where !isSo() { try? await Task.sleep(for: .milliseconds(100)) }
    return isSo()
  }

  /// The app opened once the server has ended the teacher's sign-in, by which time Sign In should be up.
  private func ended() async throws -> Teacher {
    Wire.server.set(.init(ended: [Self.teacher]))
    let app = app()
    await app.openOnce()
    try #require(await until { app.phase == .signIn }, "Sign In never came up")
    return app
  }

  private func signIn(_ teacher: String, on app: Teacher) async throws {
    Wire.server.set(.init())
    await app.signedIn(try Self.session(teacher))
    #expect(app.phase == .open)
  }

  private func share(_ course: String, of teacher: String) throws {
    let assessment = SharedShelf.Assessment(id: "a1", title: "Lab", line: "")
    let course = SharedShelf.Course(id: course, name: "Science", assessments: [assessment], teacher: teacher)
    let tray = shelf.tray()
    try Data("a page".utf8).write(to: tray.appending(path: "000"))
    try shelf.put(tray, on: assessment, of: course)
    shelf.set(course, among: [course.id])
  }

  @Test func signInComesUpWithAllThatWaitsStillHere() async throws {
    let app = try await ended()
    #expect(isAllHere)
    #expect(app.account.state == .signedOut)
    #expect(app.classes.isEmpty && app.classID == nil)
    #expect(keeper.kept == .nothing)
    // Closed and opened again, it is still Sign In.
    #expect(self.app().phase == .signIn)
    #expect(isAllHere)
  }

  /// iOS can stop the app at any moment. With nobody signed in, nothing would clear the classes at the next start.
  @Test func theClassesGoBeforeTheSignInDoes() async throws {
    let classes = "fullvision \(Self.teacher) classes"
    #expect(store.write(rows: #"[{"space":"\#(classes)","key":"k9","value":"3"}]"#) == "")
    (keeper.store, keeper.classes) = (store, classes)
    _ = try await ended()
    #expect(keeper.left == "[]")
    #expect(isAllHere)
  }

  @Test func theSameTeacherBackAgainHasItSentOnce() async throws {
    let app = try await ended()
    try await signIn(Self.teacher, on: app)
    #expect(await until { store.rows(in: waiting) == "[]" })
    let again = self.app()
    await again.openOnce()
    try await Task.sleep(for: .seconds(1))
    #expect(Wire.server.get().changes == [Self.teacher + " c1"])
  }

  /// Delete Account: what waits goes first. Turned down, the teacher is told and stays signed in.
  @Test func deletingTheAccountSendsWhatWaitsThenSignsOut() async throws {
    Wire.server.set(.init(refuses: true))
    let app = app()
    await app.openOnce()
    #expect(await app.deleteAccount().problem != nil)
    #expect(app.phase == .open && keeper.kept != .nothing)
    Wire.server.set(.init())
    let done = await app.deleteAccount(force: true)
    #expect(done.lost == nil && done.problem == nil)
    #expect(Wire.server.get().closed == [Self.teacher])
    #expect(app.phase == .signIn && keeper.kept == .nothing)
  }

  /// A Restore the server turns down never opens the classes, which are deleted that night.
  @Test func aRestoreThatIsTooLateOpensNothing() async throws {
    Wire.server.set(.init(closed: [Self.teacher], refuses: true))
    let app = app()
    await app.signedIn(try Self.session(Self.teacher))
    if case .restore = app.phase {} else { Issue.record("\(app.phase)") }
    if case .tooLate = await app.restoreAccount() {} else { Issue.record("It said nothing") }
    if case .restore = app.phase {} else { Issue.record("\(app.phase)") }
    Wire.server.set(.init(closed: [Self.teacher]))
    #expect(await app.restoreAccount() == .done)
    #expect(app.phase == .open)
  }

  @Test func anotherTeacherNeitherSendsItNorTakesItAwayAtSignOut() async throws {
    let app = try await ended()
    try await signIn(Self.other, on: app)
    try await Task.sleep(for: .seconds(1))
    #expect(app.classes.isEmpty)
    #expect(await app.signOut(force: true) == nil)
    #expect(Wire.server.get().changes == [])
    #expect(Wire.server.get().uploads == [])
    #expect(isAllHere)
    try await signIn(Self.teacher, on: app)
    #expect(await until { store.rows(in: waiting) == "[]" })
    #expect(Wire.server.get().changes == [Self.teacher + " c1"])
  }

  /// Files handed over by the share sheet wait for their own teacher too. Which classes those are is not said meanwhile.
  @Test func filesSharedFromAnotherAppWaitForTheirOwnTeacher() async throws {
    try share("k1", of: Self.teacher)
    let app = try await ended()
    #expect(shelf.waiting().map(\.course) == ["k1"])
    #expect(shelf.courses().isEmpty)
    try await signIn(Self.other, on: app)
    try share("k2", of: Self.other)
    #expect(await app.signOut(force: true) == nil)
    #expect(shelf.waiting().map(\.course) == ["k1"])
    try await signIn(Self.teacher, on: app)
    #expect(await app.signOut(force: true) == nil)
    #expect(shelf.waiting().isEmpty)
  }

  /// The sign-in ends as the class they were shared to opens. Add Work stays shut: closing it is what takes them away.
  @Test func filesSharedStayWhenTheSignInEndsAsTheirClassOpens() async throws {
    Wire.server.set(.init(classes: ["k1", "k2"]))
    let app = app()
    await app.openOnce()
    try #require(app.phase == .open && Set(app.classes.map(\.id)) == ["k1", "k2"])
    let closed = app.classID == "k1" ? "k2" : "k1"
    try share(closed, of: Self.teacher)
    Wire.server.set(.init(ended: [Self.teacher], classes: ["k1", "k2"]))
    #expect(await app.openShared() == nil)
    try #require(await until { app.phase == .signIn }, "Sign In never came up")
    #expect(shelf.waiting().map(\.course) == [closed])
  }

  /// And with nothing in the way, the class opens for them.
  @Test func filesSharedOpenTheirClass() async throws {
    Wire.server.set(.init(classes: ["k1", "k2"]))
    let app = app()
    await app.openOnce()
    try #require(app.phase == .open)
    let closed = app.classID == "k1" ? "k2" : "k1"
    try share(closed, of: Self.teacher)
    #expect(await app.openShared()?.course == closed)
    #expect(app.classID == closed)
  }

  /// A comment half typed is saved to the classes it was typed in, before they close.
  @Test func whatIsStillInABoxIsSavedFirst() async throws {
    let app = app()
    await app.openOnce()
    #expect(app.phase == .open)
    var keptIn: String?
    let classes = app.engine!
    app.saveTyped["a comment"] = { keptIn = try? await app.engine === classes ? classes.call("1") : nil }
    Wire.server.set(.init(ended: [Self.teacher]))
    await app.refresh()
    await app.tapDot()
    try #require(await until { app.phase == .signIn }, "Sign In never came up")
    #expect(keptIn == "1")
  }

  /// FullVision's server, as far as this asks it: it has the classes it is given, takes every change, and knows who asks
  /// by their token.
  fileprivate final class Wire: URLProtocol, @unchecked Sendable {
    struct Server: Sendable {
      var ended: Set<String> = []
      var classes: [String] = []
      /// Who sent each, and its id.
      var changes: [String] = []
      var uploads: [String] = []
      /// Whose accounts are set to be deleted, and whether that and Restore are turned down.
      var closed: Set<String> = []
      var refuses = false
    }
    static let server = Locked(Server())
    private static let lock = NSLock()

    override static func canInit(with request: URLRequest) -> Bool { true }
    override static func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
      let (status, body) = Self.lock.withLock { answer() }
      let head = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!
      client?.urlProtocol(self, didReceive: head, cacheStoragePolicy: .notAllowed)
      client?.urlProtocol(self, didLoad: Data(body.utf8))
      client?.urlProtocolDidFinishLoading(self)
    }

    private func answer() -> (Int, String) {
      var server = Self.server.get()
      let path = request.url!.path()
      let asks = (try? JSONSerialization.jsonObject(with: sent)) as? [String: Any] ?? [:]
      if path.hasSuffix("/token") {
        let who = asks["refresh_token"] as? String ?? ""
        return server.ended.contains(who)
          ? (400, #"{"error_code":"refresh_token_not_found","msg":"Refresh Token Not Found"}"#)
          : (200, EndedSignInTests.answer(who))
      }
      let who = request.value(forHTTPHeaderField: "Authorization")?.replacing("Bearer ", with: "") ?? ""
      guard !server.ended.contains(who) else { return (401, #"{"code":"PGRST301","message":"JWT expired"}"#) }
      if path.contains("/storage/") {
        server.uploads.append("\(who) \(path)")
        Self.server.set(server)
        return (200, "{}")
      }
      switch request.url!.lastPathComponent {
      case "my_classes": return (200, "[\(server.classes.map(course).joined(separator: ","))]")
      case "bootstrap_teacher":
        return (200, server.closed.contains(who) ? #"{"deleted_at":"2026-12-01T12:00:00Z"}"# : "{}")
      case "soft_delete_teacher", "restore_teacher":
        guard !server.refuses else { return (404, #"{"code":"P0002","message":"no pending deletion found"}"#) }
        if path.hasSuffix("restore_teacher") { server.closed.remove(who) } else { server.closed.insert(who) }
        Self.server.set(server)
        return (200, "null")
      case "files_arrived":
        let ids = asks["p_files"] as? [String] ?? []
        return (200, "[\(ids.map { "\"\($0)\"" }.joined(separator: ","))]")
      case "exchange":
        let ids = (asks["p_changes"] as? [[String: Any]] ?? []).compactMap { $0["id"] as? String }
        server.changes += ids.map { "\(who) \($0)" }
        Self.server.set(server)
        let done = ids.map { #"{"id":"\#($0)","is":"done","passedOver":[]}"# }.joined(separator: ",")
        let things = (asks["p_class"] as? String).flatMap { server.classes.contains($0) ? course($0) : nil } ?? ""
        return (
          200, #"{"number":1,"whole":true,"outcomes":[\#(done)],"things":[\#(things)],"marks":[],"returns":[]}"#
        )
      default: return (200, "null")
      }
    }
  }
}

extension EndedSignInTests.Wire {
  fileprivate func course(_ id: String) -> String {
    #"{"thing":"class","id":"\#(id)","role":"owner","number":1,"fields":{"here":true,"name":"Class \#(id)"}}"#
  }

  /// The body, which URLSession hands over as a stream.
  fileprivate var sent: Data {
    if let body = request.httpBody { return body }
    guard let stream = request.httpBodyStream else { return Data() }
    stream.open()
    defer { stream.close() }
    var (all, some) = (Data(), [UInt8](repeating: 0, count: 65_536))
    while case let count = stream.read(&some, maxLength: some.count), count > 0 {
      all.append(contentsOf: some[..<count])
    }
    return all
  }
}
