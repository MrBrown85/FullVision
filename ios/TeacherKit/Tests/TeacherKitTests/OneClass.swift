import Foundation
import TeacherKitTesting

@testable import TeacherKit

/// A server that knows one class (ios/test-kit.sh writes it) and answers `exchange`, the one call the new database takes
/// (database/functions/exchange.sql). It keeps the marks it is sent, each time they come. Offline, nothing answers.
final class OneClass: EngineHost, @unchecked Sendable {
  private let answers: [String: Any]
  private let lock = NSLock()
  private var kept: [[String: Any]] = []
  private var offline = false

  init() throws {
    let served = try JSONSerialization.jsonObject(with: Data(contentsOf: Pack.folder.appending(path: "answers.json")))
    answers = served as? [String: Any] ?? [:]
  }

  /// Each part of a mark that came: whose, on what, and what was put there.
  var marks: [[String: Any]] { lock.withLock { kept } }
  var online: Bool { lock.withLock { !offline } }
  func goOffline() { lock.withLock { offline = true } }

  func send(_ json: String, file: Data?) async -> (status: Int, text: String) {
    guard let request = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
      let path = request["path"] as? String, online
    else { return (0, "") }
    let name = path.split(separator: "/").last.map(String.init) ?? ""
    let body = request["body"] as? [String: Any] ?? [:]
    let found: Any? = name == "exchange" ? exchange(body) : answers[name]
    guard let found, let data = try? JSONSerialization.data(withJSONObject: found) else { return (200, "null") }
    return (200, String(bytes: data, encoding: .utf8) ?? "null")
  }

  /// The class whole for a device that holds none of it, else only the marks just sent, as the server now has them.
  private func exchange(_ body: [String: Any]) -> [String: Any]? {
    let classes = answers["exchange"] as? [String: Any]
    guard var answer = classes?[body["p_class"] as? String ?? ""] as? [String: Any] else { return nil }
    let changes = body["p_changes"] as? [[String: Any]] ?? []
    let edits = changes.flatMap { $0["edits"] as? [[String: Any]] ?? [] }.filter { $0["student"] != nil }
    lock.withLock { kept += edits }
    let sent: [Any] = edits.map { edit -> [String: Any] in
      let part = edit.filter { $0.key != "student" && $0.key != "work" }
      return ["student": edit["student"] ?? "", "work": edit["work"] ?? "", "parts": [part]]
    }
    if let since = body["p_since"] as? Int {
      answer["number"] = since + changes.count
      answer["whole"] = false
      for list in ["things", "marks", "returns"] { answer[list] = [Any]() }
    }
    answer["marks"] = (answer["marks"] as? [Any] ?? []) + sent
    answer["outcomes"] = changes.map { change -> [String: Any] in
      ["id": change["id"] ?? "", "is": "done", "passedOver": [Any]()]
    }
    return answer
  }

  func sessionJSON() -> String? {
    #"{"access_token":"token","user":{"id":"aaaaaaaa-0000-4000-8000-00000000000a","email":"t@example.ca"}}"#
  }
  func refresh() async -> String? { sessionJSON() }
  func signOut() {}
}

/// The door as the teachers' iPhone app packs it, built before the tests (ios/test-kit.sh).
enum Pack {
  static let name = "teacher-pack"
  static let folder = URL(filePath: #filePath).appending(path: "../../../../build/kit-pack").standardizedFileURL

  static func freshStore() -> Store {
    _ = Stops.said
    return Scratch.store { Store(url: $0, locksWithScreen: false) }
  }

  static func open(
    _ store: Store, host: OneClass?, changed: @escaping @Sendable (String, String) -> Void = { _, _ in }
  ) async throws -> Door {
    let engine = Engine(
      store: store, host: host, resources: Bundle(path: folder.path)!, pack: name, changed: changed)
    try await engine.start()
    _ = try await engine.call("FullVisionTeacher.setOnline(\(host?.online ?? true))")
    return Door(engine)
  }
}
