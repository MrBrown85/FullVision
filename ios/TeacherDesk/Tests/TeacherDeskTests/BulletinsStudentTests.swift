import AppKit
import Testing
import WebKit

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// Whom View as Student opens as (docs/plans/observations-bulletins-parity.md, N5).
@MainActor
struct BulletinsStudentTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test("N5: View as Student opens as the student whose page was open last, who is selected in the list")
  func viewAsStudentOpensAsTheOneSelected() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let students = try await desk.door.readStudents(try #require(desk.classId), order: .lastName)
    let (first, other) = (try #require(students.first), students[4])
    let page = PageInWindow(desk, at: .student(other.id))
    defer { page.close() }
    desk.place = .page(.bulletins)
    try await page.shows(Labels.viewAsStudent)
    func selected() -> [Int] {
      page.spoken.window.contentView?.all(NSTableView.self).first.map { Array($0.selectedRowIndexes) } ?? []
    }
    let roster = try await Sidebar.Roster(desk.door, try #require(desk.classId))
    let row = try #require(roster.rows.firstIndex { $0.student.id == other.id })
    try await until { selected() == [row] }
    try page.spoken.press(Labels.viewAsStudent)
    var shown = ""
    try await until {
      let web = page.spoken.front.contentView?.all(WKWebView.self).first
      shown = (try? await web?.evaluateJavaScript("document.body.innerText")) as? String ?? ""
      return shown.contains(other.firstName)
    }
    #expect(!shown.contains(first.firstName))
  }
}
