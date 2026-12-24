import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Faults found in the Mac Gradebook, each kept from coming back: docs/plans/gradebook-parity.md.
/// One at a time: the toolbar's ends by opening a sheet, which takes the keyboard from the window another is typing in.
@MainActor @Suite(.serialized)
struct GradebookFaultTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  private func demo(width: CGFloat = 1440) async throws -> GradebookWindow {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    let page = try await GradebookWindow(desk, width: width)
    try await until { page.sheet?.shows.count == 4 }
    return page
  }

  // A3: a term chosen on another page does not carry over: the Gradebook is always the year so far.
  @Test func aTermChosenElsewhereDoesNotCarryOver() async throws {
    let page = try await GradebookOpened.open(mac)
    let grades = page.shown.sheet.rows.map(\.overall)
    try await page.desk.door.showTerm(page.classId, term: 1)
    #expect(
      try await page.desk.door.readOverall(page.classId, studentId: page.shown.sheet.rows[0].student.id) != grades[0])
    let next = GradebookModel(page.desk)
    next.room = 1200
    await next.read()
    #expect(next.sheet?.rows.map(\.overall) == grades)
    #expect(try await page.desk.door.readTermShown(page.classId) == nil)
  }

  // B4: the search box keeps the keyboard and every letter as the grid follows, and × or Escape clears it.
  @Test func theSearchBoxKeepsTheKeyboardAndItsLetters() async throws {
    let page = try await demo()
    defer { page.close() }
    try await page.goToSearch()
    let students = try #require(page.sheet?.rows.map(\.student))
    func types(_ word: String) async throws {
      for end in word.indices {
        let typed = String(word[...end])
        try page.press(String(word[end]))
        let found = students.filter { student in
          [student.name, student.firstName, student.lastName, student.number].contains {
            $0.localizedCaseInsensitiveContains(typed)
          }
        }
        try await until { page.sheet?.rows.map(\.student.id) == found.map(\.id) }
        #expect(page.search?.stringValue == typed && page.isSearching)
      }
    }
    try await types("pet")
    #expect(page.sheet?.rows.map(\.student.lastName) == ["Petrov"])
    try page.press("\u{1B}", code: 53)
    try await until { page.sheet?.rows.count == students.count }
    #expect(page.search?.stringValue.isEmpty == true && page.isSearching)
    try await types("pet")
    try page.pressInSearch()
    try await until { page.sheet?.rows.count == students.count }
    #expect(page.search?.stringValue.isEmpty == true && page.isSearching)
  }

  // B18: in the narrowest window the toolbar takes another line, and every control is there to press.
  @Test func theToolbarFitsTheNarrowestWindow() async throws {
    let page = try await demo(width: DeskWindow.narrowest)
    defer { page.close() }
    let left = try #require(page.grid).convert(NSPoint.zero, to: nil).x
    try await until { page.buttonsInBar.count == 5 }
    let parts = page.viewsAndSearch + page.buttonsInBar
    for part in parts { #expect(part.minX >= left && part.maxX <= DeskWindow.narrowest) }
    for (at, part) in parts.enumerated() { #expect(!parts.dropFirst(at + 1).contains { $0.intersects(part) }) }
    for (button, show) in [(1, Rules.Show.toGrade), (2, .toReturn), (3, .questions), (0, .all)] {
      try page.pressInBar(button)
      try await until { page.sheet?.show == show }
    }
    try page.pressInBar(4)
    try await until { page.desk.making != nil }
  }
}
