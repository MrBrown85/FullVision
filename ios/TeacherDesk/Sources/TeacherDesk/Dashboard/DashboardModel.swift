import AppKit
import Foundation
import Observation
import SwiftUI
import TeacherKit

/// One class's Dashboard as it is on screen. Every number and word is the page rules' (features/dashboard/model), read
/// in one answer. Another class has a model of its own, so nothing of this one can stand beside it.
@MainActor @Observable
final class DashboardModel {
  let desk: Desk
  let classId: Door.ClassId
  /// Nil until the class has loaded: before that it would say there is nothing in it.
  private(set) var shown: Rules.Dashboard?
  /// The classes whose photos will soon be deleted.
  private(set) var photos: Rules.PhotosWarning?
  /// The Grader, while it is open.
  var grading: Grader?
  /// The one that has closed, for what it still has to say: a score typed and refused as it closed.
  private(set) var graded: Grader?
  /// Returning a pile asks first.
  var asked: MenuQuestion?
  /// Goes up when To Grade has nothing to open: the page goes to the Inbox, and rings it.
  private(set) var toInbox = 0
  @ObservationIgnored private var isOpening = false

  /// The parts under the cards that have had their first answer.
  private var here: Set<Part> = []
  private(set) var hasWaited = false
  @ObservationIgnored private var isYear = false

  /// What the page waits for before it is shown.
  enum Part { case row, competencies, students }

  init(_ desk: Desk, _ classId: Door.ClassId) {
    (self.desk, self.classId) = (desk, classId)
    guard let last = desk.dashboard.last(in: classId) else { return }
    shown = last.cards
    if last.row != nil { here.insert(.row) }
    if last.competencies != nil { here.insert(.competencies) }
    if last.students != nil { here.insert(.students) }
  }

  /// The page is shown whole: no part of it empty, or drawn at one size and then at another.
  var isWhole: Bool {
    guard let shown else { return false }
    let parts: Set<Part> = shown.hasStudents ? [.row, .competencies, .students] : [.row, .competencies]
    return hasWaited || !shown.problem.isEmpty || here.isSuperset(of: parts)
  }

  func has(_ part: Part) { if !here.contains(part) { here.insert(part) } }

  /// A part that is slow to answer does not hold back the rest for long.
  func waitForParts() async {
    guard shown != nil, !isWhole else { return }
    try? await Task.sleep(for: .milliseconds(600))
    if !Task.isCancelled { hasWaited = true }
  }

  /// The server can be asked.
  private(set) var canLook = true

  func read() async throws {
    if let now = try? await desk.door.canLook(), canLook != now { canLook = now }
    // The Grader over it changes one score after another, and each would wait for this. `closed` reads as it closes.
    guard !desk.isLocked, grading == nil else { return }
    // Every figure is the year so far, whatever term another page left on. Once, as the page opens: with that not done
    // nothing is read, or a term's figures would pass for the year's.
    if !isYear { try await desk.door.showYear(classId) }
    isYear = true
    let now = try await desk.door.rules.readDashboard(classId)
    if !Task.isCancelled, shown != now { shown = now }
    if !Task.isCancelled { desk.dashboard.keep(in: classId) { $0.cards = now } }
    if let now = try? await desk.door.rules.readPhotosWarning(classId), !Task.isCancelled, photos != now {
      photos = now
    }
  }

  /// Asks the server for the work the counts are made of.
  func look() async {
    guard !desk.isLocked else { return }
    try? await desk.door.lookForWork(classId)
  }

  /// Left open, the page goes on asking for new quiz answers, at the door's own pace. Work that didn't load is asked for
  /// again too: the server can be gone and back between two reads, and the page never hears of it.
  func keepLooking() async {
    guard !desk.isLocked, canLook else { return }
    try? await desk.door.lookForOldPhotos()
    while !Task.isCancelled {
      try? await desk.door.lookForQuizAnswers(classId)
      try? await Task.sleep(for: .seconds(60))
      if !Task.isCancelled, shown?.toGrade?.load == .failed { await look() }
    }
  }

  /// Reads a class that didn't load.
  func tryAgain() { Task { try? await desk.door.trySavingAgain() } }

  /// The cards are there, not why they can't be.
  var hasCards: Bool { shown?.problem.isEmpty == true }
  /// To Grade has a number, which opens something.
  var canGrade: Bool { [.ready, .partial, .more, .off].contains(shown?.toGrade?.load) }

  // MARK: Grading

  /// Opens the Grader on the first of the work waiting, or the first quiz when only quizzes wait. With nothing to grade it
  /// shows the Inbox, where what is left to return is. With ⌘, or in a class with no Inbox, To Grade is Assignments' own.
  func grade() {
    guard shown?.toGrade?.hasInbox == true, !NSEvent.modifierFlags.contains(.command) else { return openToGrade() }
    Task { await startGrading() }
  }

  func startGrading() async {
    guard let first = try? await desk.door.rules.readFirstWaiting(classId) else { return }
    if let ask = first.ask {
      await openGrader(ask)
    } else if let quiz = first.quiz {
      openQuiz(quiz)
    } else {
      toInbox += 1
    }
  }

  /// With the Inbox's stacks to go on through, one after another.
  func openGrader(_ ask: Rules.GradeAsk) async {
    let run = ask.run.map { stacks in
      Rules.GradingRun(
        pieces: stacks.map { Rules.RunPiece(assessmentId: $0.assessmentId, studentIds: $0.studentIds) }, show: .toGrade)
    }
    await openGrader(ask.assessmentId, ask.studentId, order: ask.studentIds, run: run)
  }

  /// The second click of a double can come before the Grader is up.
  func openGrader(
    _ assessmentId: Door.AssessmentId, _ studentId: Door.StudentId, order: [Door.StudentId],
    run: Rules.GradingRun? = nil
  ) async {
    guard !isOpening, grading == nil else { return }
    isOpening = true
    defer { isOpening = false }
    let place = Rules.GraderPlace(
      classId: classId, assessmentId: assessmentId, studentId: studentId, order: order, byGroup: false, opened: nil,
      show: run?.show ?? .all, run: run, isFirst: false)
    guard let grader = await Grader.open(place, desk) else { return }
    // The teacher may have gone on meanwhile, and the page they are on now has its own box to save.
    guard desk.place == .page(.dashboard), desk.classId == classId else { return }
    (graded, grading) = (nil, grader)
    // Quitting and signing out save the box being typed in.
    desk.finish = { [weak grader] in await grader?.finish() }
  }

  func closed(_ grader: Grader) async {
    graded = grader
    await grader.finish()
    try? await read()
  }

  /// Opens the Grader on the student and the assessment asked about, and nobody else. A question from another class opens
  /// that class first, whose own page goes on from here.
  func answer(_ question: Rules.StudentQuestion) {
    guard question.classId == classId else {
      desk.dashboard.answering = question
      Task { await desk.openClass(question.classId) }
      return
    }
    Task { await openGrader(question.assessmentId, question.studentId, order: [question.studentId]) }
  }

  /// The question this class was opened for.
  func answerAsked() {
    guard !desk.isLocked, let question = desk.dashboard.answering else { return }
    desk.dashboard.answering = nil
    if question.classId == classId { answer(question) }
  }

  /// Asks, then returns one pile, or with nil every one.
  func giveBack(_ pile: Door.AssessmentId?) {
    let (rules, classId) = (desk.door.rules, classId)
    Task {
      guard let says = (try? await rules.returnQuestion(classId, assessmentId: pile)) ?? nil else { return }
      asked = MenuQuestion(question: says) { try? await rules.returnNow(classId, assessmentId: pile) }
    }
  }
}
