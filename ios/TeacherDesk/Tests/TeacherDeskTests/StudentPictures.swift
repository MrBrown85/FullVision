import AppKit
import Foundation
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.StudentLabels

extension GradebookPictures {
  /// Each tab of the Student page, whole, by day and by night.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheStudentTabs(_ look: NSAppearance.Name) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    try await PageInWindow.seeStudent(desk)
    let name = look == .aqua ? "light" : "dark"
    let page = PageInWindow(desk, look: look, size: NSSize(width: 1440, height: 2400))
    defer { page.close() }
    try await page.studentShown()
    for tab in ["Overview", "Competencies", "Grades", "Work", "Observations", "Learner Profile"] {
      try await page.open(studentTab: tab)
      if tab == "Competencies" {
        var row: String?
        try await until {
          row = page.spoken.words.first { $0.contains(" scores") && $0.contains(", ") }
          return row != nil
        }
        try page.spoken.press(try #require(row))
        try await page.shows(Labels.overrideProficiency)
        try page.spoken.press(Labels.overrideProficiency)
      }
      try await Task.sleep(for: .milliseconds(1500))
      try take(page.spoken.window, "student-\(tab.lowercased().replacing(" ", with: "-"))-\(name)")
    }
  }

  /// In the narrowest window, and Edit Student and Full Screen.
  @Test(.enabled(if: folder != nil)) func takesTheStudentNarrow() async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    try await PageInWindow.seeStudent(desk)
    let page = PageInWindow(desk, size: NSSize(width: DeskWindow.narrowest, height: 2400))
    defer { page.close() }
    try await page.studentShown()
    for tab in ["Overview", "Competencies", "Grades", "Learner Profile"] {
      try await page.open(studentTab: tab)
      try await Task.sleep(for: .milliseconds(1200))
      try take(page.spoken.window, "student-\(tab.lowercased().replacing(" ", with: "-"))-narrow")
    }
    try page.spoken.press(Labels.editStudent)
    try await page.shows(Labels.designationsHint)
    try await Task.sleep(for: .milliseconds(600))
    try take(page.spoken.front, "student-edit")
  }

  @Test(.enabled(if: folder != nil)) func takesTheStudentFullScreenAndPreview() async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let id = try await PageInWindow.seeStudent(desk)
    let model = StudentModel(desk, PageInWindow.studentClass)
    try await model.read(.init(student: id, tab: "", version: 0))
    let tab = try await desk.door.rules.readOverviewTab(
      model.classId, studentId: id, filter: .all, competency: "", isWhole: true)
    let alone = OverviewPart(tab: tab, model: model, studentId: id, scroll: { _, _ in }, fullScreen: {})
      .environment(\.overviewSizes, OverviewSizes(isFull: true))
      .environment(desk)
      .padding(Look.space8)
      .frame(width: 1600, height: 1600, alignment: .top)
      .clipped()
      .background(Look.surface)
    let screen = try #require(ImageRenderer(content: alone).cgImage)
    try write(NSBitmapImageRep(cgImage: screen), "student-full-screen")
    model.preview()
    let preview = try #require(model.previewing)
    let page = PageInWindow(
      desk, showing: StudentPreviewSheet(preview: preview, room: CGSize(width: 1000, height: 916)),
      size: NSSize(width: 952, height: 900))
    defer { page.close() }
    try await until { preview.phase == .open }
    try await Task.sleep(for: .milliseconds(1500))
    let picture = try await preview.view.takeSnapshot(configuration: nil)
    try write(try #require(picture.tiffRepresentation.flatMap(NSBitmapImageRep.init(data:))), "student-preview")
  }
}

extension PageInWindow {
  /// Opens a student with much to show: work of each kind, and answers.
  @discardableResult
  static func seeStudent(_ desk: Desk) async throws -> Door.StudentId {
    // The one with the most work in.
    let most = try await desk.door.engine.value(
      String.self,
      """
      (() => { const work = id => getAssessments('sci8').filter(a => getStudentSubmission('sci8', id, a.id)).length;
        return getStudents('sci8').map(s => s.id).sort((a, b) => work(b) - work(a))[0]; })()
      """)
    let id = Door.StudentId(rawValue: try #require(most))
    desk.place = .student(id)
    return id
  }
}
