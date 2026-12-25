import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Assignments page on the Mac: one class's work is never under another's name (docs/plans/assignments-parity.md).
@MainActor @Suite(.inTime, .serialized)
struct AssignmentsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test func anotherClassShowsNothingOfTheLastAndIsNotCalledEmptyOnItsWay() async throws {
    let page = try await signedIn(["Only in the First"], hasOther: true)
    defer { page.close() }
    try await page.shows("Only in the First")
    try serve(["Only in the Second"], hasOther: true)
    mac.server.hold("get_class_bundle")
    let next = try #require(page.desk.classes.map(\.id).first { $0 != page.desk.classId })
    // The class on screen stays until the next is ready (Colin, Dec 24 2026): never one's work under the other's name.
    let asked = mac.server.count("get_class_bundle")
    let opening = Task { await page.desk.openClass(next) }
    try await until { mac.server.count("get_class_bundle") > asked }
    #expect(page.desk.classId != next && page.has("Only in the First") && !page.has("No Assessments Yet"))
    mac.server.letGo("get_class_bundle")
    // On every look until the new work shows. A look can come before the page is drawn again, so it is looked at twice.
    var isUnderTheNext = false
    try await until {
      if page.desk.classId == next, page.has("Only in the First") {
        try await Task.sleep(for: .milliseconds(20))
        isUnderTheNext = isUnderTheNext || page.has("Only in the First")
      }
      return page.has("Only in the Second")
    }
    await opening.value
    #expect(!isUnderTheNext && page.desk.classId == next && !page.has("No Assessments Yet"))
  }

  /// Each answer is itself a change to the class. A page that asks again at each change asks the real server without end.
  @Test func aPageLeftOpenStopsAskingTheServer() async throws {
    let page = try await signedIn(["Essay"])
    defer { page.close() }
    try await page.shows("Essay")
    try await until { mac.server.count("list_team_requests") > 0 }
    // What opening the page asks for has two seconds to come. In the two after that, next to nothing is asked.
    try await Task.sleep(for: .seconds(2))
    let opened = mac.server.requests.count
    try await Task.sleep(for: .seconds(2))
    let more = mac.server.requests.dropFirst(opened).map(\.name)
    #expect(more.count < 3, "\(more.count) more: \(Set(more).sorted())")
  }

  private func signedIn(
    _ titles: [String], modules: [String] = [], students: Int? = nil, hasOther: Bool = false
  ) async throws -> PageInWindow {
    try serve(titles, modules: modules, students: students, hasOther: hasOther)
    return PageInWindow(try await mac.signedIn(), at: .page(.assignments))
  }

  /// The stand-in server's class with this work, in the first module when there is one, each piece scored for every student.
  private func serve(
    _ titles: [String], modules: [String] = [], students: Int? = nil, hasOther: Bool = false
  ) throws {
    var one = try OneClassChanged()
    let (work, people) = (try #require(one.list("assessments").first), one.list("students"))
    func id(_ group: Int, _ index: Int) -> String { String(format: "0a%06d-0000-4000-8000-%012d", group, index) }
    one.book["assessments"] = titles.enumerated().map { index, title in
      let module: Any = modules.isEmpty ? NSNull() : id(4, 0)
      return work.merging(["id": id(1, index), "title": title, "display_order": index, "module_id": module]) { $1 }
    }
    let count = students ?? people.count
    one.book["students"] = (0..<count).map { index in
      index < people.count
        ? people[index] : people[0].merging(["id": id(2, index), "enrollment_id": id(3, index)]) { $1 }
    }
    one.book["modules"] = modules.enumerated().map { ["id": id(4, $0), "name": $1, "color": "#6366f1"] }
    one.book["tag_rows"] = [Any]()
    one.book["score_rows"] = (0..<count).flatMap { student in
      titles.indices.map { [student, $0, 3, NSNull(), ""] as [Any] }
    }
    one.serve(mac, others: hasOther ? [one.another(2, "Another Class")] : [])
  }
}

/// What the pictures of Assignments ask of its window.
extension PageInWindow {
  /// What the rules say of the open class's work now, with these cards open.
  func workList(open: [Door.AssessmentId] = []) async throws -> Rules.WorkList {
    try await desk.door.rules.readWorkList(
      try #require(desk.classId), asked: asking(open))
  }

  private func asking(_ open: [Door.AssessmentId]) -> Rules.WorkAsked {
    var asked = Rules.WorkAsked.nothing
    asked.open = open
    return asked
  }

  /// A card's blocks now, as the rules give them.
  func block(of card: Rules.WorkCard) async throws -> [Rules.WorkBlock] {
    let open = try await desk.door.rules.readOpenCard(
      try #require(desk.classId), assessmentId: card.id, asked: asking([card.id]), shown: nil)
    return try #require(open).blocks
  }

  /// Presses a folder's or a card's heading, and waits for it to be open or closed.
  func fold(_ name: String, open: Bool) async throws {
    try spoken.press(name)
    try await until { spoken.isOpen(name) == open }
  }
}
