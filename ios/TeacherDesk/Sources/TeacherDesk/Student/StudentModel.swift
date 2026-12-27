import Foundation
import Observation
import TeacherKit

/// One class's Student page as it is on screen. Who it shows, every number and word, and the tab that is open are the
/// page rules' (features/student/model/page.ts), read in one answer.
@MainActor @Observable
final class StudentModel {
  /// What the page is read for. Any of it changing reads it again.
  struct Asked: Equatable {
    let student: Door.StudentId
    let tab: String
    let version: Int
  }

  /// Something just done, and what takes it back.
  struct Told: Identifiable {
    let id = UUID()
    let words: String
    /// Nil when there is nothing to take back.
    let undo: (@MainActor () -> Void)?
  }

  let desk: Desk
  let classId: Door.ClassId
  /// How the tabs are for the student on screen. The next student has one of their own.
  private(set) var visit: StudentVisit
  private(set) var told: Told?
  /// What is open over the page.
  var grading: Grader?
  var flipping: FlipPlace?
  var previewing: StudentPreview?
  /// How big the page is, for the Grader over it.
  @ObservationIgnored var room = CGSize.zero
  var editing: StudentEdited?
  /// The observation the Observations tab is to go to, until it has.
  var asked: Door.ObservationId?
  let pictures: StudentPictures
  /// One of them is on its way.
  @ObservationIgnored var isOpening = false
  /// The tab the teacher is on, from one student to the next. '' until one is chosen: the last one opened then opens.
  private(set) var tab = ""
  /// The tab just pressed, until its page is here.
  private(set) var pressed: Rules.StudentTabId?
  private var answer: Rules.StudentPageRead?
  private var answeredFor: Door.StudentId?
  /// The open tab's answer that came with the page's, for a student or a tab just opened.
  @ObservationIgnored private(set) var first: StudentTabFirst?
  @ObservationIgnored private var hadWork = false
  @ObservationIgnored private var isYear = false
  @ObservationIgnored private var hasStarted = false
  /// The class being opened for this page. Nil when it was open already.
  @ObservationIgnored private var opening: Task<Void, any Error>?

  init(_ desk: Desk, _ classId: Door.ClassId) {
    (self.desk, self.classId, pictures) = (desk, classId, StudentPictures(desk.door))
    visit = StudentVisit(desk, classId)
  }

  /// Nil until this student's own answer is here, so nothing of the last one shows as theirs.
  func page(of student: Door.StudentId) -> Rules.StudentPageRead? { answeredFor == student ? answer : nil }

  /// What the page says of the student on screen.
  var onScreen: Rules.StudentPageRead? {
    if case .student(let id) = desk.place { page(of: id) } else { nil }
  }
  var shown: Rules.StudentPageShown? { onScreen?.shown }
  /// Today's page, at the open tab.
  var today: String? { onScreen?.today }
  var choices: StudentChoices { desk.studentChoices }

  func read(_ asked: Asked) async throws {
    let link = Rules.StudentPageLink(tab: asked.tab, observation: "", hadWork: hadWork)
    func ask() async throws -> Rules.StudentPageRead {
      try await desk.door.rules.readStudentPage(classId, studentId: asked.student, link: link)
    }
    var now = try await ask()
    // Only as the page opens: a class picked while it is up is on its way to its own page.
    if !hasStarted {
      hasStarted = true
      if now.state == .closed { open() }
    }
    // Every read waits on the one opening, since one that fails can leave the class coming for good.
    if let opening, now.state == .closed || now.state == .coming {
      if !Task.isCancelled { take(now, for: asked.student, was: asked.student) }
      try await opening.value
      now = try await ask()
    }
    // Before it is drawn, so no term's figures show first.
    if !isYear, now.shown != nil {
      try await desk.door.showYear(classId)
      isYear = true
      now = try await ask()
    }
    guard !Task.isCancelled, desk.place == .student(asked.student) else { return }
    if now.shown?.tabs.contains(where: { $0.id == .work }) == true { hadWork = true }
    let id = now.shown?.student.id ?? asked.student
    let isNext = isAnother(id, was: asked.student)
    let next = isNext ? StudentVisit(desk, classId) : visit
    // Another student or another tab: its answer is here before either is drawn, so the page is drawn once.
    if let shown = now.shown, isNext || answer?.shown?.tab != shown.tab {
      let first = await firstOfTab(shown, next, now.notice == nil)
      guard !Task.isCancelled, desk.place == .student(asked.student) else { return }
      self.first = first
    }
    take(now, for: id, was: asked.student, next)
    // One made a moment ago, by the id the server has given them: the student list follows.
    if id != asked.student { desk.place = .student(id) }
  }

  /// `was`: who was asked for, who may have another id by now.
  private func take(
    _ now: Rules.StudentPageRead, for id: Door.StudentId, was: Door.StudentId, _ next: StudentVisit? = nil
  ) {
    if isAnother(id, was: was) {
      visit = next ?? StudentVisit(desk, classId)
      told = nil
      sendHeld()
    }
    (answer, answeredFor) = (now, id)
    if pressed != nil { pressed = nil }
  }

  private func isAnother(_ id: Door.StudentId, was: Door.StudentId) -> Bool {
    answeredFor.map { $0 != was && $0 != id } ?? false
  }

  private func open() { opening = Task { _ = try await desk.door.openClass(classId) } }

  func openAgain() { if opening != nil { open() } }

  /// Asks the server for what students sent since.
  func look() async { try? await desk.door.lookForSent(classId) }

  func choose(_ chosen: Rules.StudentTabId) {
    guard chosen != pressed ?? shown?.tab else { return }
    (tab, pressed) = (chosen.rawValue, chosen)
    Task { try? await desk.door.keepLastTab(chosen.rawValue) }
  }

  func say(_ words: String, undo: (@MainActor () -> Void)?) { told = Told(words: words, undo: undo) }

  /// A goal taken off is saved once its message has gone (data-api/heldSave.ts): until then Undo brings it back as it was.
  func sendHeld() { Task { [desk] in try? await desk.door.sendHeld() } }

  func takeBack() {
    let last = told
    told = nil
    last?.undo?()
  }

  /// Its time is up, unless another message has taken its place.
  func forget(_ gone: Told) {
    guard told?.id == gone.id else { return }
    told = nil
    sendHeld()
  }

  func go(to student: Door.Student?) {
    guard let student, let shown else { return }
    tab = (pressed ?? shown.tab).rawValue
    desk.place = .student(student.id)
  }
}
