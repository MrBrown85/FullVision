import Observation
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsReflectLabels

/// The reflection builder: the draft, kept on this Mac as it changes, and the way back through what was done to it
/// (features/class-settings/web/Builder.tsx, useDraft.ts).
@MainActor @Observable
final class BuilderModel {
  /// A box the cursor can go to: a card's words, or one of its lists' lines.
  struct Box: Hashable {
    let key: String
    let name: String
    var at = 0
  }
  struct Asked: Equatable {
    let version: Int
    let draft: Rules.ReflectDraft
    let isTried: Bool
  }

  let desk: Desk
  let classId: Door.ClassId
  let talk: SettingsTalk
  let start: Rules.ReflectDraft
  /// Saved, or thrown away.
  let close: @MainActor () -> Void
  private(set) var now: Rules.BuilderNow?
  var draft: Rules.ReflectDraft
  /// Save has been pressed, so what is wrong is said.
  private(set) var isTried = false
  private(set) var isSaving = false
  private(set) var hasFailed = false
  /// Where the cursor goes next.
  var goTo: Box?
  @ObservationIgnored private var past: [(was: Rules.ReflectDraft, label: String)] = []

  init(
    _ desk: Desk, _ classId: Door.ClassId, _ talk: SettingsTalk, _ draft: Rules.ReflectDraft,
    close: @escaping @MainActor () -> Void
  ) {
    (self.desk, self.classId, self.talk) = (desk, classId, talk)
    (self.draft, start, self.close) = (draft, draft, close)
  }

  private var rules: Rules { desk.door.rules }
  var asked: Asked { Asked(version: desk.version, draft: draft, isTried: isTried) }

  func read() async throws {
    let read = try await rules.readBuilder(classId, draft: draft, start: start, isTried: isTried)
    guard !Task.isCancelled else { return }
    now = read
    if draft != start { try await desk.door.keepDraft(classId, draft: rules.keptDraft(draft)) }
  }

  func press(_ press: Rules.BuilderPress, _ at: Int, to: Int = 0, kind: Door.OwnKind? = nil) async {
    let act = Rules.BuilderAct(press: press, at: Double(at), to: Double(to), kind: kind)
    let before = draft
    guard let done = try? await rules.pressBuilder(before, act: act) else { return }
    draft = done.draft
    if !done.heard.isEmpty { AccessibilityNotification.Announcement(done.heard).post() }
    guard !done.label.isEmpty else { return }
    past = past.suffix(49) + [(before, done.label)]
    if press == .add || press == .copy { goTo = Box(key: done.draft.open, name: "words") }
    if press == .remove { talk.say(done.label) { [weak self] in self?.undo() } }
  }

  /// Words typed since stay: the cards still here are as they are now.
  @discardableResult
  func undo() -> Bool {
    guard let last = past.popLast() else { return false }
    let now = draft.cards
    draft.cards = last.was.cards.map { card in now.first { $0.key == card.key } ?? card }
    draft.open = last.was.open
    AccessibilityNotification.Announcement("Undid: \(last.label).").post()
    return true
  }

  func open(_ key: String) {
    draft.open = key
    goTo = Box(key: key, name: "words")
  }

  func save(on isOn: Bool) async {
    isTried = true
    try? await read()
    guard now?.canSave == true, !isSaving else { return }
    (isSaving, hasFailed) = (true, false)
    let isSaved = (try? await rules.saveReflection(classId, draft: draft, isOn: isOn)) == true
    (isSaving, hasFailed) = (false, !isSaved)
    if isSaved { close() }
  }

  func cancel() async {
    guard now?.isChanged == true, let asks = try? await rules.askDiscardReflection() else { return close() }
    await talk.ask(asks, isDanger: true) { [weak self] in self?.close() }
  }
}
