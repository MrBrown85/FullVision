import AppKit
import Testing
import WebKit

@testable import TeacherDesk
@testable import TeacherKit

/// Print Reports for a signed-in teacher, over the tests' stand-in server. Its pages stand in a web view with a copy of
/// the class, and only a signed-in class has to have loaded before one is drawn: Demo Mode never asks.
@MainActor
struct PrintReportsSignedInTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let second = "e0000000-0000-4000-8000-000000009002"

  /// Two categories, worth 30 and 70, with a piece out of 10 in each. The first student has 10 and 5, so 30 + 35 = 65%.
  /// The second has 10 and 10: 100%.
  private func made() throws -> OneClassChanged {
    var one = try OneClassChanged()
    let (piece, category) = (try #require(one.list("assessments").first), try #require(one.list("categories").first))
    let other = "e0000000-0000-4000-8000-000000009001"
    one.book["categories"] = [
      category.merging(["weight": 30]) { $1 },
      category.merging(["id": other, "name": "Tests", "weight": 70, "display_order": 1]) { $1 },
    ]
    let marked: [String: Any] = ["score_mode": "points", "max_points": 10, "tag_ids": [String]()]
    one.book["assessments"] = [
      piece.merging(marked) { $1 },
      piece.merging(marked.merging(["id": Self.second, "category_id": other]) { $1 }) { $1 },
    ]
    one.book["score_rows"] = [
      [0, 0, 10, NSNull(), ""], [0, 1, 5, NSNull(), ""], [1, 0, 10, NSNull(), ""], [1, 1, 10, NSNull(), ""],
    ]
    one.book["tag_rows"] = [Any]()
    return one
  }

  private func webView(in view: NSView?) -> WKWebView? {
    guard let view else { return nil }
    return view as? WKWebView ?? view.subviews.lazy.compactMap { webView(in: $0) }.first
  }

  @Test func eachStudentsReportIsDrawnWithTheirOwnGrade() async throws {
    let one = try made()
    one.serve(mac)
    let desk = try await mac.signedIn()
    let classId = try #require(desk.classId)
    let students = one.list("students").prefix(2).map {
      (id: $0["enrollment_id"] as? String ?? "", last: $0["last_name"] as? String ?? "")
    }
    let page = PageInWindow(
      desk,
      showing: PrintTab(
        desk: desk, classId: classId, reports: try await desk.door.readReports(classId),
        report: try await desk.door.readReportShown(classId)
      ) { _ in })
    defer { page.close() }
    let view = try #require(webView(in: page.spoken.window.contentView))
    func drawn() async throws -> String {
      try await view.callAsyncJavaScript(
        "return document.querySelector('main')?.innerText ?? ''", arguments: [:], contentWorld: .page) as? String ?? ""
    }
    func pick(_ id: String) async throws {
      try await until {
        try await view.callAsyncJavaScript(
          "return typeof doReports === 'function' && doReports('pickOnly', [id]) !== null", arguments: ["id": id],
          contentWorld: .page) as? Bool == true
      }
    }
    for (student, grade) in zip(students, ["65%", "100%"]) {
      try await pick(student.id)
      try await until { try await drawn().contains(student.last) }
      let words = try await drawn()
      #expect(words.contains(grade), "\(grade) in \(words)")
      #expect(!students.contains { $0.last != student.last && words.contains($0.last) }, "\(words)")
    }
    // A mark that changes while the pages are open is on them: the first student's 5 becomes 10.
    try await pick(students[0].id)
    _ = try await desk.door.setPoints(
      .init(classId: classId, studentId: .init(rawValue: students[0].id), assessmentId: .init(rawValue: Self.second)),
      points: 10)
    try await until {
      let words = try await drawn()
      return words.contains(students[0].last) && words.contains("100%")
    }
  }
}
