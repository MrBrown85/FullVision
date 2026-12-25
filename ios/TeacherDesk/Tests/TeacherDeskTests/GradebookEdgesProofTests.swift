import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Typing down from a title in the Mac's Gradebook (docs/plans/gradebook-parity.md, E15).
@MainActor @Suite(.inTime)
struct GradebookEdgesProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  // E15: a double-click on a title types down its column. Return and Tab both save and go down, past the students who
  // take no score.
  @Test func aDoubleClickOnATitleTypesDownTheColumn() async throws {
    let page = try await GridInWindow(mac)
    let column = try page.column("sci8q12")
    let layout = page.page.shown.layout
    let foot = NSPoint(x: layout.columns[column].left + layout.columns[column].width / 2, y: layout.head - 8)
    func place(_ row: Int) -> Rules.Place { Rules.Place(row: Double(row), column: Double(column)) }
    func doubleClick() async throws {
      try await page.click(at: foot, in: page.grid.heads, count: 2)
      try await until { page.model.boxPlace == place(0) || page.model.saidPlace == place(0) }
      try await page.settle()
    }
    // The second student is Excused, which takes no score.
    page.grid.menus.cellChose(.excused, try page.score(place(1)))
    try await page.settle()
    try #require(try await page.saved(1, column).status == .excused)
    try await doubleClick()
    try #require(page.model.boxPlace == place(0))
    try await page.press("4", "Enter")
    #expect(page.model.box == nil && page.model.place == place(1) && page.model.saidPlace == place(1))
    try await page.press("Enter")
    #expect(page.model.boxPlace == place(2))
    try await page.press("5", "Tab")
    #expect(page.model.boxPlace == place(3))
    #expect(try await page.saved(0, column).points == 4)
    #expect(try await page.saved(2, column).points == 5)
  }
}
