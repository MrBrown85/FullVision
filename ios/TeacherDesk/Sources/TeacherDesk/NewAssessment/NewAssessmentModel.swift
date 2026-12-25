import Foundation
import Observation
import TeacherKit

/// The assessment form while it is open: a new one, or one to change (features/new-assessment). The form itself stays in
/// the app's engine, with a rubric being written and the files picked. This says what was typed or pressed, in the order
/// it was, and shows what the page rules answer (features/new-assessment/mac).
@MainActor @Observable
final class NewAssessmentModel: Identifiable {
  /// One of the form's own windows.
  enum Window: String, Identifiable {
    case competencies, past, wording, rubric
    var id: Self { self }
  }
  /// One of the three starts of a rubric.
  enum Start: String { case blank, choose, copy }

  let desk: Desk
  private(set) var shown: Rules.FormShown
  /// Asks before a save, or before scored work is scored another way.
  let talking: Talking
  /// The same over the rubric's window, which is over the form.
  let windowTalking: Talking
  /// The quiz on it, where it has one.
  @ObservationIgnored private(set) lazy var quiz = QuizMaker(self)
  var window: Window?
  /// The start of a rubric that is open. Blank Rubric, for a new one.
  var start: Start?
  private(set) var isDone = false
  /// Cancel would lose what was typed.
  var isAskingDiscard = false
  /// Where the teacher was going when it asked. Nil for back to the page it was opened from.
  @ObservationIgnored var next: Place?
  /// It opened to be copied to another class.
  let isAtClasses: Bool
  /// New Quiz: it opens at its questions, with the keyboard in the first.
  let isNewQuiz: Bool
  /// Goes up when the title is to have the keyboard, with its words chosen.
  private(set) var titleAsked = 0
  let turns = FormTurns()
  private var turn: Task<Void, Never>? {
    get { turns.last }
    set { turns.last = newValue }
  }
  @ObservationIgnored private var askedAt = Date.distantPast

  /// What it is opened for. Each part may be left out.
  struct Asked {
    var edit: Door.AssessmentId?
    var rubric: Door.RubricId?
    var competencies: [Door.CompetencyId] = []
    var assigned = ""
    var due = ""
    var isAtClasses = false
    var isQuiz = false
  }

  /// Nil for work that is no longer in the class.
  static func open(_ classId: Door.ClassId, _ asked: Asked, _ desk: Desk) async -> NewAssessmentModel? {
    let form = Rules.FormAsked(
      classId: classId, edit: asked.edit?.rawValue ?? "", rubric: asked.rubric?.rawValue ?? "",
      competencies: asked.competencies.map(\.rawValue), assigned: asked.assigned, due: asked.due,
      isQuiz: asked.isQuiz)
    guard let shown = (try? await desk.door.rules.formOpened(form)) ?? nil else { return nil }
    let model = NewAssessmentModel(shown, asked, desk)
    // A new one opens on a blank rubric, with the keyboard still in the title. The rubric is there before the form is
    // shown: it came a moment after, and moved all that is under it.
    if !shown.isEdit, !asked.isQuiz, shown.scoring.rubric == nil { await model.openBlank() }
    await model.turn?.value
    return model
  }

  private init(_ shown: Rules.FormShown, _ asked: Asked, _ desk: Desk) {
    (self.desk, self.shown, isAtClasses, isNewQuiz) = (desk, shown, asked.isAtClasses, asked.isQuiz)
    (talking, windowTalking) = (Talking(desk), Talking(desk))
    for each in [talking, windowTalking] { each.tell = { [desk] in desk.saved.tell($0) } }
  }

  var classId: Door.ClassId { shown.classId }
  /// "New Assessment", or "Edit Assessment".
  var formName: String {
    shown.isEdit ? Rules.NewAssessmentLabels.editAssessment : Rules.NewAssessmentLabels.newAssessment
  }
  private var rules: Rules { desk.door.rules }

  // MARK: Reading

  /// Does it in its turn, and shows the form as it is after.
  func change(_ change: @escaping @MainActor (Rules) async throws -> Rules.FormShown?) {
    let last = turn
    turn = Task {
      await last?.value
      if let now = (try? await change(rules)) ?? nil, now != shown { shown = now }
    }
  }

  func did(_ does: Rules.FormDoes, _ text: String = "") { change { try await $0.formDid(does, text: text) } }
  func did(_ does: Rules.FormDoes, _ isOn: Bool) { did(does, isOn ? "on" : "") }

  /// The class has changed, here or on another device.
  func settle() { change { try await $0.readFormShown() } }

  /// What the form shows comes with these.
  func look() async {
    let door = desk.door
    Task {
      try? await rules.findFormCopies()
      settle()
    }
    // The teacher's own words for a level don't wait for the files: a row made from a competency takes them.
    Task {
      try? await door.loadWording()
      settle()
    }
    try? await door.lookForHandouts(classId)
    try? await door.lookForHandIns(classId)
    try? await door.loadCoreWords()
    settle()
  }

  /// What stopped the last save, on the part of the form it is about.
  func problem(at part: String) -> String { shown.stopAt == part ? shown.stopWords : "" }

  func askTitle() { titleAsked += 1 }

  // MARK: Asking

  /// Follows what may stop to ask, and shows the form after it.
  @discardableResult
  func follow(isInWindow: Bool = false, _ start: @escaping @MainActor (Rules) async throws -> String) async
    -> String
  {
    // The quiz's changes too: one made just before Save was left out of what was saved.
    await quiz.finish()
    await turn?.value
    let end = await (isInWindow ? windowTalking : talking).follow(start)
    settle()
    await turn?.value
    return end
  }

  func score(by way: String) {
    guard way != shown.scoring.way else { return }
    Task {
      await follow { try await $0.formScoring(way) }
      if way == "rubric", shown.scoring.rubric == nil, !shown.isEdit, start == nil { await openBlank() }
    }
  }

  // MARK: Leaving

  func save(_ way: Rules.SaveAs) {
    // Pressed twice in a row is one press: it must not go past what the first stopped to say.
    guard !isDone, Date.now.timeIntervalSince(askedAt) > 0.5 else { return }
    askedAt = .now
    Task {
      let end = await follow { try await $0.formSaving(way) }
      if end == "another" {
        start = nil
        await openBlank()
        askTitle()
      }
      guard end == "another" || end.hasPrefix("saved ") else { return await quiz.stopped() }
      if end != "another" {
        let id = Door.AssessmentId(rawValue: String(end.dropFirst(6)))
        if !shown.isEdit { desk.newest = (try? await desk.door.assessmentIdNow(id)) ?? id }
        isDone = true
      }
      Task { [desk] in await desk.saved.talking.follow { try await $0.formFollowed() } }
    }
  }

  func cancel() { leave(to: nil) }

  /// Another page was picked, or nil for Cancel. It asks first when something would be lost.
  func leave(to place: Place?) {
    next = place
    if shown.isFilledIn { isAskingDiscard = true } else { discard() }
  }

  func discard() {
    isDone = true
    Task { [desk] in try? await desk.door.rules.formDropped() }
  }
}

extension Desk {
  /// Opens New Assessment for the class on screen, with these competencies ticked, on these days, or on this rubric.
  func makeAssessment(
    for competencies: [Door.CompetencyId] = [], assigned: String = "", due: String = "", rubric: Door.RubricId? = nil
  ) {
    openForm(
      NewAssessmentModel.Asked(rubric: rubric, competencies: competencies, assigned: assigned, due: due))
  }

  /// New Quiz: the same form, with a quiz on it.
  func makeQuiz() { openForm(NewAssessmentModel.Asked(isQuiz: true)) }

  /// Opens the form on work to change. `atClasses`: at its classes, to copy it to another.
  func editAssessment(_ id: Door.AssessmentId, atClasses: Bool = false) {
    openForm(NewAssessmentModel.Asked(edit: id, isAtClasses: atClasses))
  }

  /// To the Grading tab of the form's class. The form waits, with all that is typed in it.
  func leaveForCategories(_ form: NewAssessmentModel) {
    leftForm = (form, place)
    making = nil
    place = .classSettings(form.classId, tab: "grading")
  }

  /// Class Settings has been left, by the way back or any other: the form is up again, as it was.
  func bringBackForm() {
    guard let left = leftForm else { return }
    if case .classSettings = place { return }
    (leftForm, making) = (nil, left.form)
  }

  /// It is over, and the page it was opened from is there again, or the one picked meanwhile.
  func closeForm(_ form: NewAssessmentModel) {
    keepUnsaved(NewAssessmentPage.typed, isKept: false)
    if making === form { making = nil }
    if let next = form.next { place = next }
  }

  private func openForm(_ asked: NewAssessmentModel.Asked) {
    // There is one form at a time, and that one waits.
    if let left = leftForm { return place = left.over }
    guard making == nil, let classId else { return }
    Task {
      let model = await NewAssessmentModel.open(classId, asked, self)
      if making == nil, self.classId == classId { making = model }
    }
  }
}

/// What a save of the form says and asks once it has closed, over whichever page is open.
@MainActor @Observable
final class SavedWords {
  let talking: Talking
  private(set) var told: Rules.WorkTold?
  private let desk: Desk
  @ObservationIgnored private var forgetting: Task<Void, Never>?

  init(_ desk: Desk) {
    self.desk = desk
    talking = Talking(desk)
    talking.tell = { [weak self] in self?.tell($0) }
  }

  func tell(_ told: Rules.WorkTold) {
    self.told = told
    forgetting?.cancel()
    forgetting = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(told.lasts))
      if !Task.isCancelled, self?.told == told { self?.told = nil }
    }
  }

  func takeBack() {
    let change = told?.change
    told = nil
    if let change { Task { _ = try? await desk.door.undoChange(change) } }
  }
}
