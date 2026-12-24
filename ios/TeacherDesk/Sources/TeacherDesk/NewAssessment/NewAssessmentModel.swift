import Foundation
import Observation
import TeacherKit

/// A new assessment being filled in, for the class it was opened on (features/new-assessment). The page rules say what
/// each choice changes, what stops Create, and what the class has lost or named meanwhile.
@MainActor @Observable
final class NewAssessmentModel: Identifiable {
  let desk: Desk
  /// As the teacher has it. What is typed is here at once, and the rules' answer follows.
  var draft: Rules.AssessmentDraft { didSet { if draft != oldValue { settle() } } }
  private(set) var shown: Rules.FormShown
  /// What stopped Create, until that part of the form is changed.
  private(set) var stopped: Rules.Stop?
  private(set) var isDone = false
  /// Cancel would lose what was typed.
  var isAskingDiscard = false
  /// As the rules last had it.
  private var form: Rules.AssessmentForm
  @ObservationIgnored private var turn: Task<Void, Never>?
  @ObservationIgnored private var askedAt = Date.distantPast

  static func open(_ classId: Door.ClassId, _ linked: [Door.CompetencyId], _ desk: Desk) async -> NewAssessmentModel? {
    let rules = desk.door.rules
    guard let form = try? await rules.openForm(classId, linked: linked),
      let read = try? await rules.readForm(form, draft: form.draft)
    else { return nil }
    return NewAssessmentModel(read, desk)
  }

  private init(_ read: Rules.FormRead, _ desk: Desk) {
    (self.desk, form, draft, shown) = (desk, read.form, read.form.draft, read.shown)
  }

  var classId: Door.ClassId { form.classId }

  /// The class has changed, here or on another device.
  func settle() {
    let last = turn
    turn = Task {
      await last?.value
      await read()
    }
  }

  /// Asks again when the teacher typed on meanwhile, so an answer never takes back a letter.
  private func read() async {
    while true {
      let (was, asked) = (form, draft)
      guard let now = try? await desk.door.rules.readForm(was, draft: asked) else { return }
      guard draft == asked else { continue }
      (form, shown) = (now.form, now.shown)
      if draft != now.form.draft { draft = now.form.draft }
      return
    }
  }

  func problem(at part: Rules.Stop.At) -> String { stopped?.at == part ? stopped?.words ?? "" : "" }

  /// The part the teacher is putting right no longer says so.
  func touched(_ part: Rules.Stop.At) { if stopped?.at == part { stopped = nil } }

  func create() {
    // Pressed twice in a row is one press: it must not go past what the first stopped to say.
    guard !isDone, Date.now.timeIntervalSince(askedAt) > 0.5 else { return }
    askedAt = .now
    Task {
      await turn?.value
      guard !isDone, let asked = try? await desk.door.rules.formCreated(form) else { return }
      form = asked.form
      stopped = asked.stop
      guard asked.stop == nil else { return }
      desk.newest = (try? await desk.door.assessmentIdNow(form.draft.id)) ?? form.draft.id
      isDone = true
    }
  }

  func cancel() { if shown.isFilledIn { isAskingDiscard = true } else { isDone = true } }
  func discard() { isDone = true }
}

extension Desk {
  /// Opens New Assessment for the class on screen, with these competencies ticked.
  func makeAssessment(for competencies: [Door.CompetencyId] = []) {
    guard making == nil, let classId else { return }
    Task {
      let model = await NewAssessmentModel.open(classId, competencies, self)
      if making == nil, self.classId == classId { making = model }
    }
  }
}
