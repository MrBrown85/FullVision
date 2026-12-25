import Foundation
import Observation
import TeacherKit

/// Class Results, open beside the Gradebook. What it says is the page rules' (features/class-results/model/shown.ts):
/// this keeps whose results are open, how the teacher looks at them, and what is picked.
@MainActor @Observable
final class ClassResults {
  /// The work whose results are open.
  private(set) var openOn: Door.AssessmentId?
  /// What the panel says. It stays while the panel slides away.
  private(set) var shown: Rules.ResultsShown?
  private(set) var work: Rules.Work?
  /// How the class did on each question. Nil on work with no quiz, or until its answers are here.
  private(set) var questions: Rules.QuestionResultsShown?
  /// Goes up each time it opens: the panel starts from its title, with nothing picked.
  private(set) var opening = 0

  private let desk: Desk
  private var look: Rules.ResultsLook?
  private var picked: String?
  /// The same work in the teacher's other classes, once it is found.
  private var copies: [Rules.WorkCopy] = []

  /// Gives the keyboard back to what opened it.
  @ObservationIgnored var giveBack: @MainActor () -> Void = {}

  init(_ desk: Desk) { self.desk = desk }

  /// Opens a piece of work's results, or puts them away when they are open.
  func toggle(_ work: Rules.Work) async {
    if openOn == work.assessmentId { close() } else { await open(work) }
  }

  func open(_ work: Rules.Work) async {
    // How they are looked at holds for the same work.
    let isSame = self.work?.assessmentId == work.assessmentId
    let look = isSame ? look : nil
    if !isSame { copies = [] }
    guard let now = await answer(work, look, nil) else { return }
    let questions = await answers(work)
    // All at once: the panel's title has to be there as it opens, to take the keyboard.
    (self.work, self.look, picked, shown, self.questions) = (work, look, nil, now, questions)
    openOn = work.assessmentId
    opening += 1
    Task { await findCopies(work) }
    // A quiz's answers don't come with the class.
    Task {
      _ = try? await desk.door.loadQuizAnswers(work.classId, assessmentId: work.assessmentId)
      await read()
    }
  }

  private func answers(_ work: Rules.Work) async -> Rules.QuestionResultsShown? {
    (try? await desk.door.rules.readQuestionsShown(work.classId, assessmentId: work.assessmentId)) ?? nil
  }

  /// Opens the quiz By Question, at this one.
  func open(question: Door.QuestionId) {
    guard let work else { return }
    desk.openQuiz(
      QuizLink(classId: work.classId, id: work.assessmentId, view: .question, question: question.rawValue))
  }

  /// Other classes load after the rest is on screen. Offline, they are left out.
  private func findCopies(_ work: Rules.Work) async {
    let found = try? await desk.door.findCopies(work.classId, assessmentId: work.assessmentId)
    guard let found, found != copies, self.work == work else { return }
    copies = found
    await read()
  }

  func close() {
    guard openOn != nil else { return }
    openOn = nil
    giveBack()
  }

  /// Reads them as they now are. Work that has gone takes its results with it. An answer to an older question is dropped.
  func read() async {
    guard let work, openOn != nil else { return }
    let asked = (openOn, look, picked, copies)
    let (now, questions) = (await answer(work, look, picked), await answers(work))
    guard !Task.isCancelled, asked == (openOn, look, picked, copies) else { return }
    if self.questions != questions { self.questions = questions }
    if let now { shown = now } else { openOn = nil }
  }

  private func answer(_ work: Rules.Work, _ look: Rules.ResultsLook?, _ picked: String?) async -> Rules.ResultsShown? {
    (try? await desk.door.rules.resultsAt(
      work.classId, assessmentId: work.assessmentId, look: look, key: picked, copies: copies)) ?? nil
  }

  /// Lists the students in a part of a chart. The same again, or nil, brings Below Proficient back.
  func pick(_ part: String?) {
    picked = part == shown?.picked ? nil : part
    Task { await read() }
  }

  func look(_ next: Rules.ResultsLook) {
    (look, picked) = (next, nil)
    Task { await read() }
  }
}
