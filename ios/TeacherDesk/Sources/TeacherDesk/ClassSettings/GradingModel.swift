import Observation
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// The Grading tab (features/class-settings/web/GradingTab.tsx). Course Percentage and Points and Proficiency are one
/// edit: nothing of it is saved until Save, and leaving with changes asks.
@MainActor @Observable
final class GradingModel {
  /// What the tab is read for. It is read again when any of it changes.
  struct Asked: Equatable {
    let version: Int
    let draft: Rules.PercentDraft?
    let lost: Rules.TypedOver?
    let preset: Rules.Preset?
  }
  struct Checking: Equatable {
    let asked: Asked
    let student: Door.StudentId?
  }

  let desk: Desk
  let classId: Door.ClassId
  let talk: SettingsTalk
  private(set) var now: Rules.GradingNow?
  private(set) var check: Rules.CheckNow?
  private(set) var draft: Rules.PercentDraft?
  /// What was typed over settings another device changed first.
  private(set) var lost: Rules.TypedOver?
  /// A preset the pointer is on: the ruler shows it.
  var preset: Rules.Preset?
  /// The marker or start being typed, and why what was typed isn't taken.
  private(set) var picked: String?
  private(set) var problem = ""
  /// Who Check With a Student shows.
  var student: Door.StudentId? { didSet { desk.classSettings.checked[classId] = student } }
  /// A category whose work is being given another, with the words for it.
  private(set) var moving: (id: Door.CategoryId, says: String)?
  /// Asked before changes are left.
  @ObservationIgnored private var discards: Rules.SettingsQuestion?
  @ObservationIgnored private var isSaving = false
  @ObservationIgnored private var turn: Task<Void, Never>?
  @ObservationIgnored private var drag: (key: String, to: Double)?

  init(_ desk: Desk, _ classId: Door.ClassId, _ talk: SettingsTalk) {
    (self.desk, self.classId, self.talk) = (desk, classId, talk)
    student = desk.classSettings.checked[classId]
  }

  private var rules: Rules { desk.door.rules }
  var asked: Asked { Asked(version: desk.version, draft: draft, lost: lost, preset: preset) }
  var checking: Checking { Checking(asked: asked, student: student) }

  func read() async throws {
    if let draft, !isSaving, let rebased = try await rules.rebasedPercent(classId, draft: draft) {
      guard !Task.isCancelled, self.draft == draft else { return }
      self.draft = rebased.draft
      if let lost = rebased.lost { self.lost = lost }
    }
    if discards == nil { discards = try await rules.askDiscard() }
    let now = try await rules.readGrading(classId, draft: draft, lost: lost, preset: preset)
    // The student's grade comes with the cards the first time, so nothing moves once they show.
    if self.now == nil {
      let check = try? await rules.readCheck(classId, picked: student, draft: draft, preset: preset)
      if !Task.isCancelled, let check { self.check = check }
    }
    if !Task.isCancelled { self.now = now }
  }

  /// A drag doesn't wait for it.
  func readCheck() async {
    if draft != nil { try? await Task.sleep(for: .milliseconds(120)) }
    guard !Task.isCancelled else { return }
    let check = try? await rules.readCheck(classId, picked: student, draft: draft, preset: preset)
    if !Task.isCancelled, let check { self.check = check }
  }

  // MARK: What saves at once

  func choose(style: Door.GradingStyle) {
    Task { try? await desk.door.saveGradingStyle(classId, style: style) }
  }
  func choose(order: Door.LevelOrder) {
    Task { _ = try? await desk.door.saveLevelOrder(classId, levels: order) }
  }

  /// A method, how much newer work counts, how much is counted, or courses counting the same. One that moves a grade asks.
  func choose(_ change: Door.SetupChange) async {
    await talk.ask(try await rules.askSetup(classId, change: change)) { [desk, classId] in
      _ = try? await desk.door.saveSetup(classId, change: change)
    }
  }

  // MARK: The edit

  func edit() {
    Task {
      let started = try? await rules.editPercent(classId)
      (lost, picked, problem) = (nil, nil, "")
      draft = started
    }
  }

  func cancel() { (draft, preset, picked, problem, moving) = (nil, nil, nil, "", nil) }

  func dismiss() {
    lost = nil
    Task { try? await desk.door.dismissCategoryNotice(classId) }
  }

  /// One change after another, each to the draft the last one left.
  func change(_ make: @escaping @MainActor (Rules, Rules.PercentDraft) async throws -> Rules.PercentDraft) {
    let last = turn
    turn = Task {
      await last?.value
      guard let draft else { return }
      if let next = try? await make(rules, draft), self.draft != nil { self.draft = next }
    }
  }

  /// Waits for what was pressed before.
  func settled() async { await turn?.value }

  private func take(_ make: @escaping @MainActor (Rules, Rules.PercentDraft) async throws -> Rules.RulerEdit) {
    change { [weak self] rules, draft in
      let edited = try await make(rules, draft)
      self?.problem = edited.problem
      return edited.draft
    }
  }

  func pick(_ key: String?) { (picked, problem) = (picked == key ? nil : key, "") }
  func type(_ key: String, _ typed: String) { take { try await $0.typeGrip($1, key: key, typed: typed) } }
  func putBack(_ key: String) { take { try await $0.putGripBack($1, key: key) } }
  func take(_ preset: Rules.Preset) {
    (self.preset, problem) = (nil, "")
    change { try await $0.takePreset($1, preset: preset) }
  }

  /// Only the last place a drag has reached is worked out.
  func drag(_ key: String, to value: Double) {
    let isWaiting = drag != nil
    drag = (key, value)
    guard !isWaiting else { return }
    take { [weak self] rules, draft in
      let to = self?.drag
      self?.drag = nil
      return try await rules.typeGrip(draft, key: to?.key ?? key, typed: String(to?.to ?? value))
    }
  }

  func save() {
    Task {
      await settled()
      guard let draft, now?.canSave == true, !isSaving else { return }
      await talk.ask(try await rules.askPercent(classId, draft: draft)) { [weak self] in await self?.send(draft) }
    }
  }

  private func send(_ sent: Rules.PercentDraft) async {
    isSaving = true
    defer { isSaving = false }
    do {
      // It changed on another device while the question was open.
      guard try await rules.rebasedPercent(classId, draft: sent) == nil else { return }
      let change = try await rules.changeOf(sent)
      guard try await desk.door.savePercent(classId, change: change) else { return }
      cancel()
      guard let scale = change.scale else { return }
      talk.say(Labels.markersSaved) { [desk, classId] in
        _ = try? await desk.door.undoScale(classId, saved: scale, before: sent.saved.scale)
      }
    } catch {}
  }

  // MARK: Categories

  func name(of id: Door.CategoryId) -> Binding<String> {
    Binding {
      self.draft?.categories.first { $0.id == id }?.name ?? ""
    } set: { typed in
      self.set(id) { $0.name = typed }
    }
  }

  func set(_ id: Door.CategoryId, _ change: (inout Door.WeightedCategory) -> Void) {
    guard let at = draft?.categories.firstIndex(where: { $0.id == id }) else { return }
    if var category = draft?.categories[at] {
      change(&category)
      draft?.categories[at] = category
    }
  }

  func weigh(_ id: Door.CategoryId, _ typed: String) {
    Task { if let weight = try? await rules.weightTyped(typed) { set(id) { $0.weight = weight } } }
  }

  /// A category that holds work asks where the work goes before it is deleted.
  func remove(_ row: Rules.CategoryNow) {
    Task {
      let id = row.category.id
      guard let draft, let how = try? await rules.deletingCategory(classId, draft: draft, id: id) else { return }
      switch how {
      case .gone: change { try await $0.dropCategory($1, id: id) }
      case .wait: talk.say(Labels.saveNewFirst)
      case .move:
        moving = (id, (try? await rules.movingSaid(row.work, name: row.category.name)) ?? "")
      case .ask:
        guard let asks = try? await rules.askDeleteOnly(row.work) else { return }
        await talk.ask(asks, isDanger: true) { [weak self] in
          self?.change { try await $0.dropCategory($1, id: id) }
        }
      }
    }
  }

  func stopMoving() { moving = nil }

  /// Its work goes to another, and it goes. Both wait for Save.
  func moveAndDelete(_ id: Door.CategoryId, to other: Door.CategoryId) {
    moving = nil
    change { [classId] rules, draft in
      let moved = try await rules.moveWork(classId, draft: draft, from: id, to: other)
      return try await rules.dropCategory(moved, id: id)
    }
  }

  // MARK: Leaving

  /// The tab, the class or the page is about to go: with changes, the window stays and asks.
  func hold(from was: Place) {
    let to = desk.place
    guard to != was, asksToQuit, let discards else { return }
    let mayLeave = desk.mayLeave
    desk.mayLeave = { _ in }
    // Put back at once, not through `place`: that asks Add Work first and lands later, and this would hear it as leaving.
    desk.closeWork()
    desk.placed = was
    desk.mayLeave = mayLeave
    talk.asked = SettingsTalk.Question(asks: discards, no: Labels.keepEditing, isDanger: true) { [weak self] in
      self?.cancel()
      self?.desk.place = to
    }
  }

  // MARK: Quitting

  /// Quitting would lose what only Save keeps. The same question as leaving the page.
  func mayQuit() async -> Bool {
    guard asksToQuit, let discards else { return true }
    // Asked already, by leaving or by another ⌘Q.
    guard talk.asked == nil else { return false }
    return await withCheckedContinuation { done in
      var question = SettingsTalk.Question(asks: discards, no: Labels.keepEditing, isDanger: true) { [weak self] in
        self?.cancel()
        done.resume(returning: true)
      }
      question.said = { done.resume(returning: false) }
      talk.asked = question
    }
  }
}

extension GradingModel: HoldsQuitting {
  var asksToQuit: Bool { draft != nil && now?.isChanged == true }
}
