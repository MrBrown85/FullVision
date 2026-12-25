import Observation
import TeacherKit

/// The Reporting Terms tab: the terms being changed, and Save Terms (features/class-settings/web/useTerms.ts). What is
/// typed stays through the other tabs and classes until it is saved or cancelled.
@MainActor @Observable
final class TermsModel {
  struct Asked: Equatable {
    let version: Int
    let draft: Rules.TermsDraft?
  }

  let desk: Desk
  let classId: Door.ClassId
  let talk: SettingsTalk
  private(set) var tab: Rules.TermsTab?
  private(set) var draft: Rules.TermsDraft?
  private(set) var from: Rules.TermsFrom?
  /// What the last save said: which classes didn't take them.
  private(set) var said: [String] = []
  private(set) var isSaving = false
  @ObservationIgnored private var turn: Task<Void, Never>?

  init(_ desk: Desk, _ classId: Door.ClassId, _ talk: SettingsTalk) {
    (self.desk, self.classId, self.talk) = (desk, classId, talk)
    draft = desk.classSettings.terms[classId]
    // A school picked and not used is forgotten with the page.
    draft?.picked = ""
  }

  /// The tab is left: a school picked and not used is forgotten.
  func left() {
    draft?.picked = ""
    desk.classSettings.terms[classId]?.picked = ""
  }

  /// Kept through the other tabs and classes, and asked about before the app quits.
  private func keep(_ draft: Rules.TermsDraft?) {
    desk.classSettings.terms[classId] = draft
    desk.keepTerms()
  }

  private var rules: Rules { desk.door.rules }
  var asked: Asked { Asked(version: desk.version, draft: draft) }

  func read() async throws {
    let now = try await rules.readTermsFrom(classId)
    guard !Task.isCancelled else { return }
    var shown = draft
    let isTouched = shown.map { $0.isChanged || $0.isOpen || $0.isOwn } ?? false
    // Terms saved on another device, or just loaded, take the place of ones not being changed.
    if shown == nil || (now.saved != from?.saved && !isTouched) {
      let picked = shown?.picked ?? ""
      shown = try await rules.startTerms(now)
      shown?.picked = picked
    }
    guard let shown, let tab = try await rules.readTermsTab(classId, draft: shown), !Task.isCancelled else { return }
    (from, draft, self.tab) = (now, shown, tab)
  }

  /// One change after another, each to the draft the last one left.
  func change(_ make: @escaping @MainActor (Rules, Rules.TermsDraft) async throws -> Rules.TermsDraft) {
    let last = turn
    turn = Task {
      await last?.value
      guard let draft, let next = try? await make(rules, draft) else { return }
      self.draft = next
      keep(next)
      said = []
    }
  }
  func settled() async { await turn?.value }

  /// Another class's dates are read fresh before they can be used.
  func pick(_ id: String) {
    change { try await $0.pickDatesFrom($1, picked: id) }
    Task {
      if let other = try? await rules.classPicked(id) as Door.ClassId? { try? await desk.door.readClassAgain(other) }
    }
  }

  func cancel() {
    keep(nil)
    Task { if let from, let fresh = try? await rules.startTerms(from) { (draft, said) = (fresh, []) } }
  }

  func save() async {
    guard !isSaving else { return }
    await settled()
    guard let draft else { return }
    isSaving = true
    defer { isSaving = false }
    guard let also = try? await rules.alsoSaved(classId, draft: draft),
      let plan = try? await desk.door.planTerms(classId, terms: draft.terms, also: also)
    else { return }
    await askThenSave(plan)
  }

  /// Asks before a grade would change, and again when others would by the time the answer comes.
  private func askThenSave(_ plan: Door.TermsPlan) async {
    await talk.ask(try await rules.askTerms(plan)) { [weak self] in await self?.send(plan) }
  }

  private func send(_ plan: Door.TermsPlan) async {
    guard let answer = try? await desk.door.saveTerms(plan) else { return }
    if let again = answer.askAgain { return await askThenSave(again) }
    if answer.saved.contains(classId) {
      keep(nil)
      if let now = try? await rules.readTermsFrom(classId), let fresh = try? await rules.startTerms(now) {
        (from, draft) = (now, fresh)
      }
    }
    said = (try? await rules.termsSavedSays(answer)) ?? []
  }
}
