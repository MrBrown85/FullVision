import AppKit
import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// The Quizzes page each way of grading, by day and by night, and a student's in the narrowest window.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheQuizzesPage(_ look: NSAppearance.Name) async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    let classId = try #require(desk.classId)
    let asked = Rules.RowAsked(
      windowHeight: 800, top: 180, width: 1150, isStacked: false, seen: "", open: nil, isAdding: false, isOver: false)
    let inbox = try #require(try await desk.door.rules.readMiddleRow(classId, asked: asked).inbox)
    let id = try #require(inbox.view.stacks.first { $0.title == "Plant Growth Quick Check" }).assessmentId
    let tone = look == .aqua ? "light" : "dark"
    for (view, width) in [
      (Rules.QuizView.student, 1440.0), (.question, 1440), (.competency, 1440),
      (.student, Double(DeskWindow.narrowest)),
    ] {
      let page = PageInWindow(
        desk, at: .quiz(QuizLink(classId: classId, id: id, view: view)), look: look,
        size: NSSize(width: width, height: 900))
      defer { page.close() }
      try await page.shows("sent")
      try await Task.sleep(for: .seconds(2))
      try take(page.spoken.window, "quiz-\(view.rawValue)-\(Int(width))-\(tone)")
    }
  }

  /// The quiz on the assessment form, with a question of each kind open.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesAQuizBeingMade(_ look: NSAppearance.Name) async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    desk.makeQuiz()
    try await until { desk.making?.shown.hasQuiz == true }
    let form = try #require(desk.making)
    let maker = QuizMaker(form)
    let page = PageInWindow(
      desk, showing: NewAssessmentSheet(model: form), look: look, size: NSSize(width: 860, height: 2000))
    defer { page.close() }
    try await page.shows("Quiz Settings")
    let tone = look == .aqua ? "light" : "dark"
    for kind in ["choice", "number", "blanks", "match", "order"] {
      maker.list(.add, kind)
      try await until { maker.shown?.question?.kind.rawValue == kind }
      form.settle()
      try await Task.sleep(for: .seconds(1))
      try take(page.spoken.window, "making-\(kind)-\(tone)")
    }
    maker.list(.preview)
    try await until { maker.shown?.preview != nil }
    form.settle()
    try await Task.sleep(for: .seconds(1))
    try take(page.spoken.window, "making-preview-\(tone)")
  }
}
