import Foundation

@testable import TeacherKit

/// A server that knows one class (ios/test-mac.sh writes it), and keeps the marks it is sent. Offline, nothing answers.
final class OneClass: EngineHost, @unchecked Sendable {
  private let answers: [String: Any]
  private let lock = NSLock()
  private var kept: [[String: Any]] = []
  private var offline = false

  init() throws {
    let served = try JSONSerialization.jsonObject(with: Data(contentsOf: Pack.folder.appending(path: "answers.json")))
    answers = served as? [String: Any] ?? [:]
  }

  var marks: [[String: Any]] { lock.withLock { kept } }
  var online: Bool { lock.withLock { !offline } }
  func goOffline() { lock.withLock { offline = true } }

  func send(_ json: String, file: Data?) async -> (status: Int, text: String) {
    guard let request = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
      let path = request["path"] as? String, online
    else { return (0, "") }
    let name = path.split(separator: "/").last.map(String.init) ?? ""
    if name == "upsert_tag_score", let body = request["body"] as? [String: Any] { lock.withLock { kept.append(body) } }
    guard let answer = answers[name], let data = try? JSONSerialization.data(withJSONObject: answer) else {
      return (200, "null")
    }
    return (200, String(bytes: data, encoding: .utf8) ?? "null")
  }

  func sessionJSON() -> String? {
    #"{"access_token":"token","user":{"id":"aaaaaaaa-0000-4000-8000-00000000000a","email":"t@example.ca"}}"#
  }
  func refresh() async -> String? { sessionJSON() }
  func signOut() {}
}

/// The door as the app packs it, built before the tests (ios/test-mac.sh).
enum Pack {
  static let folder = URL(filePath: #filePath).appending(path: "../../../../build/door-pack").standardizedFileURL

  static func freshStore() -> Store {
    Store(url: URL.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"), locksWithScreen: false)!
  }

  static func open(
    _ store: Store, host: OneClass?, changed: @escaping @Sendable (String, String) -> Void = { _, _ in }
  ) async throws -> Door {
    let engine = Engine(
      store: store, host: host, resources: Bundle(path: folder.path)!, pack: "door-pack", changed: changed)
    try await engine.start()
    _ = try await engine.call("FullVisionTeacher.setOnline(\(host?.online ?? true))")
    return Door(engine)
  }
}
