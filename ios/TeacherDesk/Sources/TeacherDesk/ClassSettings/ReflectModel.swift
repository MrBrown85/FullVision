import Observation
import TeacherKit

private typealias Labels = Rules.ClassSettingsReflectLabels

/// The Reflect tab: its cards, and what is open in their place (features/class-settings/web/ReflectTab.tsx).
@MainActor @Observable
final class ReflectModel {
  struct Asked: Equatable {
    let version: Int
    let grade: Double?
  }
  let desk: Desk
  let classId: Door.ClassId
  let talk: SettingsTalk
  private(set) var now: Rules.ReflectTabNow?
  /// Picked for a class with no single grade.
  var grade: Double?
  /// What the last press on a card said, by card.
  private(set) var said: [String: String] = [:]
  private(set) var turning: Set<String> = []
  var building: BuilderModel?
  /// Whose answers are open.
  var answersTo: String?
  @ObservationIgnored private var hasLooked = false

  init(_ desk: Desk, _ classId: Door.ClassId, _ talk: SettingsTalk) {
    (self.desk, self.classId, self.talk) = (desk, classId, talk)
  }

  private var door: Door { desk.door }
  private var rules: Rules { desk.door.rules }
  var asked: Asked { Asked(version: desk.version, grade: grade) }

  func read() async throws {
    let now = try await rules.readReflectTab(classId, grade: grade)
    guard !Task.isCancelled else { return }
    self.now = now
    // One half built is where the teacher left it.
    if !hasLooked, now != nil {
      hasLooked = true
      if building == nil, let draft = try await rules.halfBuilt(classId) { build(draft) }
    }
  }

  func build(_ id: String) {
    Task { if let draft = try? await rules.openBuilder(classId, id: id) { build(draft) } }
  }

  private func build(_ draft: Rules.ReflectDraft) {
    building = BuilderModel(desk, classId, talk, draft) { [weak self] in
      guard let self else { return }
      building = nil
      Task { try? await self.door.keepDraft(self.classId, draft: "") }
    }
  }

  /// It shows On while it saves.
  func turn(_ card: Rules.ReflectLine, on isOn: Bool) async {
    said[card.key] = nil
    guard isOn else {
      if !card.id.isEmpty { try? await door.turnOff(classId, id: card.id) }
      return
    }
    turning.insert(card.key)
    let isDone = (try? await rules.turnOnReflection(classId, key: card.key, grade: grade)) == true
    turning.remove(card.key)
    if !isDone { said[card.key] = Labels.cantTurnOn }
    try? await read()
  }

  /// Saves one thing about a card, and says when it couldn't.
  func save(_ card: Rules.ReflectLine, _ change: @escaping @MainActor (Door, Door.ClassId) async throws -> Bool) {
    Task {
      let isSaved = (try? await change(door, classId)) == true
      said[card.key] = isSaved ? nil : Labels.cantSave
      try? await read()
    }
  }

  func takeOut(_ question: Rules.ReadyLine, of card: Rules.ReflectLine) {
    Task {
      try? await rules.questionTakenOut(classId, id: card.id, questionId: question.id)
      talk.say("Question \(Int(question.number)) removed") { [rules] in try? await rules.questionPutBack() }
    }
  }

  func setCheckIn(_ card: Rules.ReflectLine, _ isOn: Bool) {
    Task { try? await door.setCheckIn(classId, id: card.id, isOn: isOn) }
  }

  /// A closing date gone by is refused.
  func close(_ card: Rules.ReflectLine, on day: String) async -> String {
    let wrong = (try? await rules.closingWrong(classId, day: day)) ?? ""
    if wrong.isEmpty { save(card) { try await $0.setCloses($1, id: card.id, day: day) } }
    return wrong
  }

  func copy(_ card: Rules.ReflectLine, to other: Rules.ReflectOther) {
    Task {
      let isDone = (try? await door.copyReflection(classId, id: card.id, to: other.id)) == true
      said[card.key] = isDone ? (try? await rules.copiedReflectionSaid(other.name)) : Labels.cantCopy
    }
  }

  /// Only one of the teacher's own, and only while nobody has answered.
  func delete(_ card: Rules.ReflectLine) async {
    guard let asked = try? await rules.askReflectionDeleted(classId, id: card.id) else { return }
    guard let asks = asked.asks else { return said[card.key] = asked.says }
    await talk.ask(asks, isDanger: true) { [weak self] in
      guard let self else { return }
      let why = (try? await rules.reflectionDeleted(classId, id: card.id)) ?? Labels.cantDelete
      said[card.key] = why.isEmpty ? nil : why
      try? await read()
    }
  }

  func openStudent(_ id: Door.StudentId) {
    Task {
      await desk.openClass(classId)
      desk.place = .student(id)
    }
  }
}
