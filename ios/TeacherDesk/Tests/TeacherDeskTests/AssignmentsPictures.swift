import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// Assignments by day and by night, in a usual window and in the narrowest, with one card open and one folder closed.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesAssignments(_ look: NSAppearance.Name) async throws {
    for width in [1440, DeskWindow.narrowest] {
      let desk = try await PageInWindow.demoDesk(try OneMac())
      let page = PageInWindow(desk, at: .page(.assignments), look: look, size: NSSize(width: width, height: 900))
      defer { page.close() }
      let folders = try await page.workList().folders.filter { $0.isOpen && !$0.cards.isEmpty }
      try #require(folders.count > 1)
      try await page.shows(folders[1].cards[0].title)
      try await page.fold(folders[1].name, open: false)
      try await page.fold(folders[0].cards[0].title, open: true)
      try await Task.sleep(for: .milliseconds(500))
      try take(page.spoken.window, "assignments-\(Int(width))-\(look == .aqua ? "light" : "dark")")
    }
  }

  /// Bulk Edit, the Calendar and one student's cards, by day and by night.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesAssignmentsViews(_ look: NSAppearance.Name) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let day = look == .aqua ? "light" : "dark"
    let page = PageInWindow(desk, at: .page(.assignments), look: look)
    defer { page.close() }
    for view in [Door.AssignView.bulk, .calendar, .assess] {
      try await desk.door.setAssignView(view)
      try await Task.sleep(for: .seconds(1.5))
      try take(page.spoken.window, "assignments-\(view.rawValue)-\(day)")
    }
    let first = try #require(try await page.workList().folders.flatMap(\.cards).first { !$0.isDraft })
    let student = try #require(try await page.block(of: first).first)
    desk.openWork(WorkLink(classId: try #require(desk.classId), open: first.id, student: student.studentId))
    try await Task.sleep(for: .seconds(1.5))
    try take(page.spoken.window, "assignments-student-\(day)")
  }

  /// What opens over it, each in a window of its own: the form, new and on a scored piece, the Rubric Bank, its editor,
  /// Print Rubrics and Add From Another Class.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesWhatOpensOverAssignments(_ look: NSAppearance.Name) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let classId = try #require(desk.classId)
    let model = AssignmentsModel(desk, classId)
    try await model.read()
    let card = try #require(model.cards.first { $0.title.contains("Light Refraction") })
    let new = try #require(await NewAssessmentModel.open(classId, NewAssessmentModel.Asked(), desk))
    try await takeOne(NewAssessmentSheet(model: new), desk, look, "form-new", NSSize(width: 860, height: 1500))
    let edit = try #require(await NewAssessmentModel.open(classId, NewAssessmentModel.Asked(edit: card.id), desk))
    edit.did(.takes, true)
    try await takeOne(NewAssessmentSheet(model: edit), desk, look, "form-edit", NSSize(width: 860, height: 1500))
    try await takeOne(RubricBank(model: model), desk, look, "bank", NSSize(width: 1120, height: 700))
    let rubric = try #require(try await desk.door.readLastRubric(classId))
    _ = try await desk.door.rules.rubricWindowOpened(classId, id: Door.RubricId(rawValue: rubric))
    try await takeOne(RubricWindowSheet { false }, desk, look, "editor", NSSize(width: 1100, height: 700))
    let print = PrintRubricsBox(work: PrintWork(classId: classId, assessmentId: card.id)) { _ in }
    try await takeOne(print, desk, look, "print-rubrics", NSSize(width: 860, height: 640))
    let bring = BringIn(classId: classId) { _ in }
    try await takeOne(bring, desk, look, "bring-in", NSSize(width: 860, height: 620))
  }

  /// How long a card scored on a rubric takes to open for a whole class. It checks no speed.
  @Test(.enabled(if: folder != nil)) func timesARubricCard() async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let page = PageInWindow(desk, at: .page(.assignments))
    defer { page.close() }
    let card = try #require(
      try await page.workList().folders.flatMap(\.cards).first { $0.title == "Cell Microscope Lab" })
    try await page.shows(card.title)
    let opened = try await ContinuousClock().measure {
      try page.spoken.press(card.title)
      try await Task.sleep(for: .milliseconds(50))
      while page.spoken.isOpen(card.title) != true { try await Task.sleep(for: .milliseconds(5)) }
      page.spoken.window.displayIfNeeded()
    }
    print("Assignments, a rubric's card for the class opened in \(opened)")
  }

  private func takeOne(
    _ view: some View, _ desk: Desk, _ look: NSAppearance.Name, _ name: String, _ size: NSSize
  ) async throws {
    let page = PageInWindow(desk, showing: view, look: look, size: size)
    defer { page.close() }
    try await Task.sleep(for: .seconds(2.5))
    try take(page.spoken.window, "\(name)-\(look == .aqua ? "light" : "dark")")
  }
}
