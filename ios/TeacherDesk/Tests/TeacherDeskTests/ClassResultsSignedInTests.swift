import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Class Results for a signed-in teacher of two classes, over the tests' stand-in server: from every way in, the figures
/// are the open class's own.
@MainActor @Suite(.inTime, .serialized)
struct ClassResultsSignedInTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let (first, second) = ("e0000000-0000-4000-8000-000000000001", "e0000000-0000-4000-8000-000000007001")

  /// One piece out of 10 in each class. Worked by hand: 10, 8 and 4 come to 22, so 7.3 of 10, and the middle one is 8.
  /// 5, 5, 6, 9 and 1 come to 26, so 5.2 of 10, and the middle one is 5.
  private static let ones = ["Class Average 7.3/10 · 73%", "Median 8/10", "Lowest 4/10", "Highest 10/10"]
  private static let others = ["Class Average 5.2/10 · 52%", "Median 5/10", "Lowest 1/10", "Highest 9/10"]

  private func serve() throws {
    var one = try OneClassChanged()
    let piece = try #require(one.list("assessments").first)
    one.book["assessments"] = [
      piece.merging(["score_mode": "points", "max_points": 10, "tag_ids": [String]()]) { $1 }
    ]
    (one.book["tag_rows"], one.book["criterion_rows"]) = ([Any](), [Any]())
    one.book["score_rows"] = [10, 8, 4].enumerated().map { [$0, 0, $1, NSNull(), ""] as [Any] }
    var other = one
    other.book["score_rows"] = [5, 5, 6, 9, 1].enumerated().map { [$0, 0, $1, NSNull(), ""] as [Any] }
    // The other class's students and work are its own.
    let words = try #require(String(bytes: JSONSerialization.data(withJSONObject: other.bundled()), encoding: .utf8))
    let own = words.replacing("-8000-000000000", with: "-8000-000000007")
    mac.server.answer("get_class_bundle", of: Self.second, try JSONSerialization.jsonObject(with: Data(own.utf8)))
    one.serve(mac, others: [one.course.merging(["id": Self.second, "name": "Another Class"]) { $1 }])
  }

  private func figures(_ results: ClassResults) -> [String] {
    (results.shown?.figures ?? []).map {
      "\($0.name) \($0.text)\($0.more)".trimmingCharacters(in: .whitespaces)
    }
  }

  /// A click on the average under the first column.
  private func fromTheAverage(_ page: GradebookWindow) async throws -> [String] {
    let grid = try #require(page.grid)
    let box = grid.cells.box(grid.shown.layout.rows, 0)
    try page.click(grid.cells.convert(NSPoint(x: box.midX, y: box.midY), to: nil))
    try await until { grid.model.results.openOn != nil && grid.model.results.shown != nil }
    return figures(grid.model.results)
  }

  /// A card's menu, then the button in the open card.
  private func fromTheCard(_ desk: Desk) async throws -> [[String]] {
    let model = AssignmentsModel(desk, try #require(desk.classId))
    try await model.read()
    let card = try #require(model.cards.first)
    model.choose("results", on: card)
    try await until { model.results.openOn == card.id && model.results.shown != nil }
    let menu = figures(model.results)
    model.results.close()
    model.change { rules, _ in try await rules.openWork(card.id, show: nil) }
    let page = PageInWindow(desk, showing: AssignmentsPage(model: model))
    defer { page.close() }
    try await until { page.spoken.canPress(Labels.classResults) }
    try page.spoken.press(Labels.classResults)
    try await until { model.results.openOn == card.id && model.results.shown != nil }
    return [menu, figures(model.results)]
  }

  @Test("B1 B12 C5: from the average, a card's menu and an open card, the figures are the open class's")
  func theFiguresAreTheOpenClasss() async throws {
    try serve()
    let desk = try await mac.signedIn()
    if desk.classId?.rawValue != Self.first { await desk.openClass(Door.ClassId(rawValue: Self.first)) }
    let page = try await GradebookWindow(desk)
    defer { page.close() }
    try await until { page.sheet?.rows.count == 5 }
    // Read first, so that a failure says what was shown.
    let ones = [try await fromTheAverage(page)] + (try await fromTheCard(desk))
    #expect(ones == [Self.ones, Self.ones, Self.ones])

    await desk.openClass(Door.ClassId(rawValue: Self.second))
    desk.place = .page(.gradebook)
    try await until { page.sheet?.pieces.first?.assessment.id.rawValue.contains("-8000-000000007") == true }
    #expect(page.grid?.model.results.openOn == nil)
    let others = [try await fromTheAverage(page)] + (try await fromTheCard(desk))
    #expect(others == [Self.others, Self.others, Self.others])
  }
}
