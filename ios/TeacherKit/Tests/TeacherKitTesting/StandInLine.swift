import Foundation

@testable import TeacherKit

/// The server's end of a live line, as Supabase Realtime speaks: [join ref, ref, topic, event, payload].
public final class StandInLine: LiveLine, @unchecked Sendable {
  private struct Joined {
    let ref: Any
    let topic: String
    let watching: [[String: Any]]
  }

  private let words: AsyncStream<String>
  private let feed: AsyncStream<String>.Continuation
  private let isUp: Bool
  private let lock = NSLock()
  private var joined: Joined?
  private var tokens: [String] = []

  init(isUp: Bool) {
    self.isUp = isUp
    (words, feed) = AsyncStream.makeStream()
  }

  public func open() async -> Bool { isUp }
  public func hear() async -> String? { await words.first { _ in true } }
  public func hangUp() { feed.finish() }

  /// The class listened to, and the tokens it was asked with, oldest first.
  public var topic: String? { lock.withLock { joined?.topic } }
  public var tokensSeen: [String] { lock.withLock { tokens } }

  public func say(_ text: String) {
    guard let all = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [Any], all.count == 5,
      let topic = all[2] as? String, let event = all[3] as? String, let payload = all[4] as? [String: Any]
    else { return }
    if let token = payload["access_token"] as? String { lock.withLock { tokens.append(token) } }
    var response: [String: Any] = [:]
    if event == "phx_join" {
      let asked = (payload["config"] as? [String: Any])?["postgres_changes"] as? [[String: Any]] ?? []
      let watching = asked.enumerated().map { $1.merging(["id": $0 + 1]) { $1 } }
      lock.withLock { joined = Joined(ref: all[0], topic: topic, watching: watching) }
      response["postgres_changes"] = watching
    }
    if event == "phx_leave" { lock.withLock { joined = nil } }
    send([all[0], all[1], topic, "phx_reply", ["status": "ok", "response": response]])
  }

  /// The class has moved on to `version`, changed last by the page `client`.
  public func tell(version: Int, by client: String = "another-device") {
    guard let joined = lock.withLock({ joined }) else { return }
    let record: [String: Any] = ["version": version, "last_client": client]
    let columns = [["name": "version", "type": "int8"], ["name": "last_client", "type": "text"]]
    let data: [String: Any] = [
      "type": "UPDATE", "schema": "public", "table": "course_sync_cursor", "commit_timestamp": "2026-12-21T00:00:00Z",
      "columns": columns, "record": record, "old_record": [String: Any](), "errors": NSNull(),
    ]
    let ids = joined.watching.compactMap { $0["id"] }
    send([joined.ref, NSNull(), joined.topic, "postgres_changes", ["ids": ids, "data": data]])
  }

  private func send(_ message: [Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: message) else { return }
    feed.yield(String(bytes: data, encoding: .utf8) ?? "")
  }
}
