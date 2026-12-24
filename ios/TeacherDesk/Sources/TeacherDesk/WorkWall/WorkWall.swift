import Observation
import TeacherKit

/// The Work Wall while it is open: how it is sorted and narrowed, and what the page rules show of it
/// (features/work-wall/mac/page.ts).
@MainActor @Observable
final class WorkWall {
  /// What it is read for. A change in it reads again.
  struct Asked: Hashable {
    let version: Int
    let asked: Rules.WallAsked
  }

  let desk: Desk
  let classId: Door.ClassId
  let assessmentId: Door.AssessmentId
  /// Add Work has just been closed: its button has the keyboard.
  let isAfterAddWork: Bool
  private(set) var asked = Rules.WallAsked(sort: nil, show: .all, by: "")
  /// Nil until it is read, and when there is no work to show any more.
  private(set) var shown: Rules.WallShown?
  let pictures: StudentPictures

  init(_ desk: Desk, _ classId: Door.ClassId, _ assessmentId: Door.AssessmentId, isAfterAddWork: Bool = false) {
    (self.desk, self.classId, self.assessmentId) = (desk, classId, assessmentId)
    self.isAfterAddWork = isAfterAddWork
    pictures = StudentPictures(desk.door)
    // What came in since the class was opened.
    Task { try? await desk.door.askForSentWork(classId) }
  }

  var readFor: Asked { Asked(version: desk.version, asked: asked) }

  func read() async {
    let asked = asked
    let now: Rules.WallShown?
    do { now = try await desk.door.rules.readWorkWall(classId, id: assessmentId, asked: asked) } catch { return }
    guard asked == self.asked else { return }
    if shown != now { shown = now }
    // As it opened: grading the last of it doesn't put the cards in another order.
    if let now, asked.sort == nil { self.asked.sort = now.sort }
  }

  func sort(_ sort: Rules.WallSort) { asked.sort = sort }

  /// A second press on the one that is on shows everyone again.
  func show(_ show: Rules.WallShow) { asked.show = show == asked.show ? .all : show }

  func look(by view: String) { asked.by = view }

  /// Adding work comes back to the wall.
  func addWork() { desk.go(to: .addWork(assessmentId), fromWall: true) }

  func rubric(of student: Door.StudentId) async -> Rules.RubricCard? {
    (try? await desk.door.rules.readRubricCard(classId, studentId: student, id: assessmentId)) ?? nil
  }

  func page(_ page: Door.HandedInPage, of student: Door.StudentId) -> StudentPictures.Page {
    let cell = Door.Cell(classId: classId, studentId: student, assessmentId: assessmentId)
    return StudentPictures.Page(cell: cell, id: page.id, size: page.hasThumb ? .thumb : .page)
  }
}
