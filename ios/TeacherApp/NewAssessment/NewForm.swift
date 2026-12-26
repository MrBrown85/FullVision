import Foundation
import Observation
import TeacherKit

/// The New Assessment form while it is open. The form itself is the web's (features/new-assessment) and stays in the
/// engine: this says what was typed or tapped, in the order it was, and shows what the form answers.
@MainActor @Observable
final class NewForm: Identifiable {
  let teacher: Teacher
  private(set) var shown: Rules.FormShown
  /// Asks before a save, or says what a save did.
  let talking: Talking
  private(set) var isSaving = false
  private(set) var isDone = false
  /// Goes up when the form is a fresh one, so every box starts over with it.
  private(set) var round = 0
  @ObservationIgnored private var turn: Task<Void, Never>?

  var rules: Rules { Rules(teacher.engine) }
  var door: Door { Door(teacher.engine) }
  /// Leaving would lose nothing.
  var isEmpty: Bool { !shown.isFilledIn }

  /// A new one for the class on screen, or a draft to finish. Nil when it can't be opened.
  static func open(_ teacher: Teacher, draft: String = "") async -> NewForm? {
    guard let classID = teacher.classID else { return nil }
    let asked = Rules.FormAsked(
      classId: Door.ClassId(rawValue: teacher.current(classID)), edit: teacher.current(draft), rubric: "",
      competencies: [], assigned: "", due: "", isQuiz: false)
    guard let shown = (try? await Rules(teacher.engine).formOpened(asked)) ?? nil else { return nil }
    return NewForm(teacher, shown)
  }

  private init(_ teacher: Teacher, _ shown: Rules.FormShown) {
    (self.teacher, self.shown, talking) = (teacher, shown, Talking(teacher))
  }

  // MARK: Changing it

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

  func team(_ does: Rules.TeamDoes, _ student: String = "", to: Double? = nil) {
    change {
      try await $0.teamDid(does, student: student, to: to)
      return try await $0.readFormShown()
    }
  }

  /// The class has changed, here or on another device.
  func settle() { change { try await $0.readFormShown() } }

  /// Everything typed and tapped so far is in the form.
  func settled() async { await turn?.value }

  /// What the form shows comes with these.
  func look() async {
    async let copies: Void? = try? rules.findFormCopies()
    async let words: Void? = try? door.loadWording()
    async let handouts: Void? = try? door.lookForHandouts(shown.classId)
    async let asked: Void? = try? door.lookForHandIns(shown.classId)
    async let core: Void? = try? door.loadCoreWords()
    _ = await (copies, words, handouts, asked, core)
    settle()
  }

  /// What stopped the last save, on the part of the form it is about.
  func problem(at part: String) -> String { shown.stopAt == part ? shown.stopWords : "" }

  // MARK: What may stop to ask

  /// Follows it to its end, and shows the form after it.
  @discardableResult
  func follow(_ start: @escaping @MainActor (Rules) async throws -> String) async -> String {
    await settled()
    let end = await talking.follow(start)
    settle()
    await settled()
    return end
  }

  func score(by way: String) {
    guard way != shown.scoring.way else { return }
    Task { await follow { try await $0.formScoring(way) } }
  }

  /// Nil for no rubric. True once the form is on it.
  func use(_ rubric: Door.RubricId?) async -> Bool {
    await follow { try await $0.formRubricUsed(rubric) }
    return rubric == nil || shown.scoring.rubric != nil
  }

  func copy(_ rubric: Door.RubricId, from other: Door.ClassId) async -> Bool {
    await follow { try await $0.formRubricCopied(other, id: rubric) }
    return shown.scoring.rubric != nil
  }

  // MARK: Leaving

  func save(_ way: Rules.SaveAs) async {
    guard !isSaving, !isDone else { return }
    isSaving = true
    defer { isSaving = false }
    let end = await follow { try await $0.formSaving(way) }
    guard end == "another" || end.hasPrefix("saved ") else { return }
    teacher.changed()
    // The other classes it was put in may each ask something, over the form while it is still up.
    await talking.follow { try await $0.formFollowed() }
    teacher.changed()
    if end == "another" { round += 1 } else { isDone = true }
  }

  func drop() async {
    await turn?.value
    try? await rules.formDropped()
  }
}
