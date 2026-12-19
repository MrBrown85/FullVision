import Foundation
import Testing

@testable import StudentApp

/// See the Rubric: work not back yet shows its rubric's words with no level (shared/student-view.ts), in Demo Mode's
/// Science Fair Proposal.
@MainActor @Suite struct RubricTests {
  @Test func workNotBackShowsItsRubricWithNoLevel() throws {
    let page = try #require(try DemoClass.pages(.both).first)
    let fair = try #require(page.pieces.first { $0.title == "Science Fair Proposal" })
    let rubric = try #require(fair.result.rubric)
    #expect(fair.stand == .toDo && !fair.hasFeedback)
    #expect(rubric.rows.map(\.name) == ["Testable Question", "Plan"])
    #expect(rubric.rows.allSatisfy { $0.text.isEmpty && $0.whole?.contains { $0.you == true } == false })
    #expect(rubric.rows.first?.whole?.map(\.name) == ["Emerging", "Developing", "Proficient", "Extending"])
  }
}
