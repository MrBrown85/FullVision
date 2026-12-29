import Foundation
import Testing

@testable import TeacherKit

/// FullVision's server as a test needs it, reached as the real one is: one teacher, one class (ios/test-mac.sh writes
/// it), signing in, and the internet going away. Each has a connection of its own, so tests run side by side.
public final class StandInServer: @unchecked Sendable {
  public struct Request: Sendable {
    public let name: String
    public let query: [String: String]
    public let token: String?
    public let body: Data
  }

  public static let password = "stand-in"
  private static let all = Locked<[String: StandInServer]>([:])

  public let connection: URLSession
  private let id = UUID().uuidString
  private let lock = NSLock()
  private var asked: [Request] = []
  private var answers: [String: Any]
  private var refusals: [String: (status: Int, body: String)] = [:]
  private var pauses: [String: Duration] = [:]
  private var held: Set<String> = []
  private var isOffline = false
  private var tokens = 0
  private var opened: [StandInLine] = []
  /// The teacher and their password, as Supabase Auth has them.
  private var teacher: [String: Any] = [
    "id": "aaaaaaaa-0000-4000-8000-00000000000a", "email": "t@example.ca",
    "user_metadata": ["display_name": "Ms. Test"],
  ]
  private var password = StandInServer.password

  public init(folder: URL) throws {
    _ = Stray.isStopped
    let served = try JSONSerialization.jsonObject(with: Data(contentsOf: folder.appending(path: "answers.json")))
    answers = served as? [String: Any] ?? [:]
    let setup = URLSessionConfiguration.ephemeral
    setup.protocolClasses = [Wire.self]
    setup.httpAdditionalHeaders = ["x-stand-in": id]
    connection = URLSession(configuration: setup)
    Self.all.set(Self.all.get().merging([id: self]) { $1 })
  }

  public var requests: [Request] { lock.withLock { asked } }
  public func count(_ name: String) -> Int { requests.count { $0.name == name } }
  public func goOffline(_ gone: Bool = true) {
    lock.withLock { isOffline = gone }
    if gone { lines.forEach { $0.hangUp() } }
  }
  /// Every line opened for live changes, oldest first.
  public var lines: [StandInLine] { lock.withLock { opened } }
  @Sendable public func line(to address: URL) -> (any LiveLine)? {
    lock.withLock {
      let line = StandInLine(isUp: !isOffline)
      opened.append(line)
      return line
    }
  }
  /// Another device gives the class's first tag mark `level`: the class's new version, not yet told to anyone.
  public func markElsewhere(_ level: Int) -> Int {
    lock.withLock {
      var bundle = answers["get_class_bundle"] as? [String: Any] ?? [:]
      var book = bundle["gradebook"] as? [String: Any] ?? [:]
      var marks = book["tag_rows"] as? [[Any]] ?? []
      let version = (bundle["version"] as? Int ?? 0) + 1
      marks[0][3] = level
      book["tag_rows"] = marks
      bundle["gradebook"] = book
      bundle["version"] = version
      answers["get_class_bundle"] = bundle
      return version
    }
  }
  public func answer(_ name: String, _ value: Any) { lock.withLock { answers[name] = value } }
  /// What is asked of one class, where the others have the answer above.
  public func answer(_ name: String, of classId: String, _ value: Any) { answer("\(name) \(classId)", value) }
  public func refuse(_ name: String, _ status: Int, _ body: String) {
    lock.withLock { refusals[name] = (status, body) }
  }
  public func allow(_ name: String) { lock.withLock { refusals[name] = nil } }
  public func pause(_ name: String, _ time: Duration) { lock.withLock { pauses[name] = time } }
  /// Leaves every `name` unanswered until `letGo`.
  public func hold(_ name: String) { lock.withLock { _ = held.insert(name) } }
  public func letGo(_ name: String) { lock.withLock { _ = held.remove(name) } }

  /// The teacher changed somewhere else, as by the link in an email: nil takes a field away.
  public func teacher(_ changes: [String: Any?]) {
    lock.withLock { for (name, value) in changes { teacher[name] = value } }
  }

  /// What Supabase Auth does with a change (supabase/auth, internal/api/user.go).
  private func change(_ asks: [String: Any]) -> [String: Any] {
    lock.withLock {
      if let data = asks["data"] { teacher["user_metadata"] = data }
      if let email = asks["email"] {
        (teacher["new_email"], teacher["email_change_sent_at"]) = (email, "2026-12-23T18:00:00Z")
      }
      if let new = asks["password"] as? String {
        password = new
        teacher["email_change_sent_at"] = nil
      }
      return teacher
    }
  }

  /// A session as signing in gives one, that runs out in `seconds`.
  public func session(seconds: Double = 3600) -> TeacherSession {
    TeacherSession(answer: (try? JSONSerialization.data(withJSONObject: signedIn(seconds))) ?? Data())!
  }

  private func signedIn(_ seconds: Double) -> [String: Any] {
    let (made, user) = lock.withLock {
      tokens += 1
      return (tokens, teacher)
    }
    return ["access_token": "access-\(made)", "refresh_token": "refresh-\(made)", "expires_in": seconds, "user": user]
  }

  fileprivate static func of(_ request: URLRequest) -> StandInServer? {
    all.get()[request.value(forHTTPHeaderField: "x-stand-in") ?? ""]
  }

  fileprivate func take(_ request: Request) async -> (status: Int, body: Data)? {
    let (pause, refusal, gone) = lock.withLock {
      asked.append(request)
      return (pauses[request.name], refusals[request.name], isOffline)
    }
    if let pause { try? await Task.sleep(for: pause) }
    while lock.withLock({ held.contains(request.name) }) { try? await Task.sleep(for: .milliseconds(10)) }
    if gone { return nil }
    if let refusal { return (refusal.status, Data(refusal.body.utf8)) }
    let body = (try? JSONSerialization.jsonObject(with: request.body)) as? [String: Any]
    if request.name == "token", request.query["grant_type"] == "password",
      body?["password"] as? String != lock.withLock({ password })
    {
      return (400, Data(#"{"error_code":"invalid_credentials","msg":"Invalid login credentials"}"#.utf8))
    }
    if request.name == "user", let body {
      return (200, (try? JSONSerialization.data(withJSONObject: change(body))) ?? Data())
    }
    let value: Any =
      request.name == "token"
      ? signedIn(3600)
      : lock.withLock {
        answers["\(request.name) \(body?["p_course_id"] as? String ?? "")"] ?? answers[request.name] ?? NSNull()
      }
    return (200, (try? JSONSerialization.data(withJSONObject: value, options: .fragmentsAllowed)) ?? Data())
  }
}

/// A request on the Mac's own connection, past every stand-in: it is refused, and the run fails. On Dec 24 2026 a test's
/// card requests reached the real server that way. A connection the app makes for itself can't be seen from here, so
/// .swiftlint.yml allows none.
public final class Stray: URLProtocol, @unchecked Sendable {
  /// The one address the guard's own test asks for. No such site can exist.
  public static let proof = URL(string: "https://guard.invalid/asked")!
  /// Put on once and never taken off.
  public static let isStopped = URLProtocol.registerClass(Stray.self)

  /// A server a test runs on this Mac itself, as LineTests does, is no stranger.
  override public static func canInit(with request: URLRequest) -> Bool {
    !["localhost", "127.0.0.1"].contains(request.url?.host())
  }
  override public static func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override public func stopLoading() {}

  override public func startLoading() {
    if let url = request.url, url != Self.proof {
      Issue.record("Asked for outside the stand-in server: \(url.host() ?? "")\(url.path())")
    }
    client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
  }
}

private final class Wire: URLProtocol, @unchecked Sendable {
  override static func canInit(with request: URLRequest) -> Bool { true }
  override static func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func stopLoading() {}

  override func startLoading() {
    guard let server = StandInServer.of(request), let url = request.url else {
      client?.urlProtocol(self, didFailWithError: URLError(.badServerResponse))
      return
    }
    let asks = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
    let asked = StandInServer.Request(
      name: url.lastPathComponent, query: Dictionary(asks.map { ($0.name, $0.value ?? "") }) { $1 },
      token: request.value(forHTTPHeaderField: "Authorization"), body: request.httpBodyStream.map(Self.read) ?? Data())
    Task { @Sendable in
      guard let answer = await server.take(asked) else {
        self.client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
        return
      }
      let response = HTTPURLResponse(url: url, statusCode: answer.status, httpVersion: nil, headerFields: nil)!
      self.client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
      self.client?.urlProtocol(self, didLoad: answer.body)
      self.client?.urlProtocolDidFinishLoading(self)
    }
  }

  private static func read(_ stream: InputStream) -> Data {
    stream.open()
    defer { stream.close() }
    var (all, some) = (Data(), [UInt8](repeating: 0, count: 65_536))
    while case let count = stream.read(&some, maxLength: some.count), count > 0 {
      all.append(contentsOf: some[..<count])
    }
    return all
  }
}

/// Keeps a session in memory, as the Keychain keeps the app's. While it is locked it says nothing and keeps nothing new.
public final class KeptInMemory: SessionKeeper {
  public let isLocked = Locked(false)
  private let kept: Locked<TeacherSession?>
  public init(_ session: TeacherSession? = nil) { kept = Locked(session) }
  public func read() -> TeacherSession? { kept.get() }
  public func look() -> KeptSession {
    if isLocked.get() { return .locked }
    return kept.get().map { .found($0) } ?? .nothing
  }
  public func write(_ session: TeacherSession?) { if !isLocked.get() { kept.set(session) } }
}
