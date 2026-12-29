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

extension OneMac {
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
