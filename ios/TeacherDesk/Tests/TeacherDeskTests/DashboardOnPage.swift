import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension PageInWindow {
  /// What the rules say of the open class now.
  func rules() async throws -> Rules.Dashboard {
    try await desk.door.rules.readDashboard(try #require(desk.classId))
  }

  /// Counts the page's calls of one read or save, once each has ended.
  func counting(_ call: String) async throws -> () async throws -> Int {
    let (door, engine) = ("FullVisionDoor.\(call)", desk.door.engine)
    _ = try await engine.call(
      """
      (() => {
        const was = \(door);
        const count = (globalThis.ended ??= {});
        count['\(call)'] = 0;
        \(door) = async (...asked) => { try { return await was(...asked); } finally { count['\(call)']++; } };
      })()
      """)
    return { try await engine.value(Int.self, "ended['\(call)']") ?? 0 }
  }

  /// The Dashboard of a class that has never been on this Mac, and that the server won't give.
  static func classNotLoaded(_ mac: OneMac, look: NSAppearance.Name = .aqua) async throws -> PageInWindow {
    let one = try OneClassChanged()
    one.serve(mac, others: [one.another(2, "Another Class")])
    let desk = try await mac.signedIn()
    let next = try #require(desk.classes.map(\.id).first { $0 != desk.classId })
    mac.server.refuse("get_class_bundle", 500, #"{"message":"Failed to fetch"}"#)
    let page = PageInWindow(desk, look: look)
    await desk.openClass(next)
    try await page.shows(Rules.DashboardLabels.classFailedTitle)
    return page
  }
}

extension OneClassChanged {
  /// Takes work and returns grades, with nothing marked yet and, when `isSent`, one piece in from the first student. The
  /// last piece may be a quiz.
  mutating func takeWork(_ mac: OneMac, isSent: Bool = true) throws {
    course.merge(["student_page_enabled": true, "return_grades": "on_return", "send_work": true]) { $1 }
    for name in ["score_rows", "tag_rows"] { book[name] = [Any]() }
    let student = try #require(list("students").first?["enrollment_id"])
    let pieces = list("assessments").compactMap { $0["id"] }
    let sent = "2026-12-01T17:40:00Z"
    var takes = pieces.map { ["id": $0, "students_send": "photos", "after_due": "keep", "group_work": "each"] }
    takes[takes.count - 1]["students_send"] = "nothing"
    let work: [String: Any] = [
      "id": "f0000000-0000-4000-8000-000000000001", "assessment_id": pieces[0], "enrollment_id": student, "version": 1,
      "state": "sent", "sent_by": "student", "on_paper": false, "is_late": false, "created_at": sent, "sent_at": sent,
      "files": [Any](),
    ]
    mac.server.answer("list_course_grade_returns", [String: Any]())
    mac.server.answer("list_quiz", ["quiz": NSNull(), "questions": [Any]()] as [String: Any])
    mac.server.answer("list_course_feedback", ["markup": [Any](), "reflections": [Any]()])
    mac.server.answer(
      "list_course_submissions_since",
      [
        "bucket": "student-photos", "course": ["send_work": true, "keep_photos_until": "end_of_year"],
        "assessments": takes, "submissions": isSent ? [work] : [], "uploads": [Any](),
      ])
  }
}
