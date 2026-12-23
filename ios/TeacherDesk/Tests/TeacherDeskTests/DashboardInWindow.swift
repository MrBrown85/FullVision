import AppKit
import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The app's window on the Dashboard, read and pressed as VoiceOver does.
@MainActor
final class DashboardInWindow {
  let desk: Desk
  private(set) var spoken: SpokenWindow!
  /// The addresses its links opened.
  private(set) var opened: [String] = []

  init(_ desk: Desk, look: NSAppearance.Name = .aqua, size: NSSize = NSSize(width: 1440, height: 800)) {
    self.desk = desk
    let opens = OpenURLAction { [weak self] url in
      self?.opened.append(url.absoluteString)
      return .handled
    }
    // Drawn as it is with the teacher in it, though no window of a test's ever is in front: blue buttons are blue.
    let view = DeskWindow(desk: desk).environment(\.openURL, opens).environment(\.controlActiveState, .key)
    spoken = SpokenWindow(view, look: look)
    spoken.window.setContentSize(size)
  }

  static func demo(_ mac: OneMac) async throws -> DashboardInWindow {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    return DashboardInWindow(desk)
  }

  func close() { spoken.close() }

  /// What the rules say of the open class now.
  func rules() async throws -> Rules.Dashboard {
    try await desk.door.rules.readDashboard(try #require(desk.classId))
  }

  /// Waits for words on the page, or a button or link of that name.
  func shows(_ words: String, _ at: SourceLocation = #_sourceLocation) async throws {
    for _ in 0..<1000 where !has(words) { try await Task.sleep(for: .milliseconds(20)) }
    #expect(has(words), "\(words) is not in \(spoken.words)", sourceLocation: at)
  }
  func has(_ words: String) -> Bool { spoken.words.contains { $0.contains(words) } }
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
