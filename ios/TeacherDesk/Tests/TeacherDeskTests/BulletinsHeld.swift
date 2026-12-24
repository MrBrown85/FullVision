import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension PageInWindow {
  /// What the rules say of the open class now.
  func bulletinsRules() async throws -> Rules.BulletinsPage {
    try await desk.door.rules.readBulletinsPage(try #require(desk.classId))
  }
}

/// The page's 15 seconds, held: they pass when a test says so.
@MainActor
struct HeldTurns {
  let desk: Desk

  init(_ desk: Desk) async throws {
    self.desk = desk
    _ = try await desk.door.engine.call(
      """
      (() => {
        const [start, stop, turns] = [setInterval, clearInterval, new Map()];
        globalThis.__turns = turns;
        let last = 0;
        globalThis.setInterval = (fn, ms, ...rest) => {
          if (ms !== 15000) return start(fn, ms, ...rest);
          turns.set(--last, fn);
          return last;
        };
        globalThis.clearInterval = id => void (turns.delete(id) || stop(id));
      })()
      """)
  }

  /// How many are waiting for their 15 seconds.
  func count() async throws -> Int {
    try #require(try await desk.door.engine.value(Int.self, "__turns.size"))
  }

  func pass() async throws { _ = try await desk.door.engine.call("[...__turns.values()].forEach(fn => fn())") }
}

extension OneMac {
  /// The class's own Student Page switch, on, as its teacher left it.
  func studentPageOn() throws {
    var one = try OneClassChanged()
    one.course.merge(["student_page_enabled": true]) { $1 }
    one.serve(self)
  }

  /// What the server answers of a class's bulletins.
  func bulletins(_ rows: [[String: Any]], isPageOn: Bool = true) {
    let common: [String: Any] = [
      "kind": "announcement", "posted_at": "2026-10-17T04:00:00Z", "files": [Any](), "can_see": 1,
    ]
    let all = rows.enumerated().map { at, row in
      common.merging(["id": "b0000000-0000-4000-8000-00000000000\(at)"]) { $1 }.merging(row) { $1 }
    }
    let said: [String: Any] = [
      "can_see": 1, "no_card": 0, "paused": 0, "page_on": isPageOn, "more": false, "bulletins": all,
    ]
    server.answer("list_bulletins", said)
  }
}
