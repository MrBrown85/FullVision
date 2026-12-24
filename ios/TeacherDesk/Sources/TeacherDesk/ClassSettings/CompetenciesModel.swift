import Foundation
import Observation
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// The Competencies tab (features/class-settings/web/CompetenciesTab.tsx, useMap.ts). A change that moves a grade asks
/// first; the rest save at once.
@MainActor @Observable
final class CompetenciesModel {
  /// A box that saves as it is left.
  enum Box: Hashable {
    case name(Door.CompetencyId)
    case code(Door.CompetencyId)
    case words(Door.CompetencyId)
    case iCan(Door.CompetencyId, Int)
    case newICan(Door.CompetencyId)
    case folder(Door.FolderId)
    case subject(Door.SubjectId)
  }
  enum Doing: Equatable { case list, select, relink, review }

  let desk: Desk
  let classId: Door.ClassId
  let talk: SettingsTalk
  private(set) var now: Rules.MapNow?
  private(set) var levels: [Door.CompetencyId: [Door.LevelMeaning]] = [:]
  var doing = Doing.list
  /// The cards open, and the folders shut.
  var opened: Set<Door.CompetencyId> = []
  var shut: Set<Door.FolderId> = []
  /// Just made: ready to be named.
  var fresh: Box?
  /// Ticked in Select.
  var ticked: Set<Door.CompetencyId> = []
  /// Whose Where These Appear is open.
  var showing: Door.ClassCompetency?
  /// What Re-link, or a file, would change.
  var review: Rules.ReviewAsked?
  let boxes = SavedBoxes<Box>()

  init(_ desk: Desk, _ classId: Door.ClassId, _ talk: SettingsTalk) {
    (self.desk, self.classId, self.talk) = (desk, classId, talk)
    boxes.save = { [weak self] in try await self?.save($1, in: $0) ?? "" }
  }

  var rules: Rules { desk.door.rules }

  func read() async throws {
    let now = try await rules.readMapNow(classId)
    var levels: [Door.CompetencyId: [Door.LevelMeaning]] = [:]
    for id in opened { levels[id] = try await desk.door.readLevelWords(classId, id: id) }
    guard !Task.isCancelled else { return }
    (self.now, self.levels) = (now, levels)
  }

  /// The bank's words for each level, and the courses' names.
  func load() async {
    async let words: Void? = try? desk.door.askForLevelWords()
    async let bank: Void? = try? desk.door.loadCurriculum()
    _ = await (words, bank)
  }

  static func act(
    _ kind: Rules.MapActKind, _ ids: [Door.CompetencyId] = [], folder: Door.FolderId? = nil,
    before: Door.CompetencyId? = nil, subject: Door.SubjectId? = nil, text: String = "", lines: [String] = [],
    isOne: Bool = false
  ) -> Rules.MapAct {
    Rules.MapAct(
      kind: kind, ids: ids, folder: folder, before: before, subject: subject, text: text, lines: lines, isOne: isOne)
  }

  /// Asks first when it would move a grade. `then` runs once it is saved.
  /// What a box says, which stays in the box when it can't be saved.
  private func keeps(_ act: Rules.MapAct) async throws {
    let asks = try await rules.askMapAct(classId, act: act)
    guard asks == nil else { return await does(act) }
    _ = try await rules.saveMapAct(classId, act: act)
  }

  func does(_ act: Rules.MapAct, then: @escaping @MainActor () -> Void = {}) async {
    await talk.ask(try await rules.askMapAct(classId, act: act)) { [weak self] in
      guard let self, (try? await rules.saveMapAct(classId, act: act)) == true else { return }
      try? await read()
      then()
    }
  }
  func press(_ act: Rules.MapAct, then: @escaping @MainActor () -> Void = {}) {
    Task { await does(act, then: then) }
  }

  func open(_ id: Door.CompetencyId) {
    if opened.remove(id) == nil { opened.insert(id) }
    Task { try? await read() }
  }

  func add() {
    Task {
      guard let id = try? await desk.door.newCompetencyId() else { return }
      opened.insert(id)
      await does(Self.act(.add, [id])) { [weak self] in self?.fresh = .name(id) }
    }
  }

  /// A folder with these in it.
  func addFolder(_ ids: [Door.CompetencyId] = []) {
    Task {
      guard let id = try? await desk.door.newFolderId() else { return }
      await does(Self.act(.addFolder, ids, folder: id)) { [weak self] in self?.fresh = .folder(id) }
    }
  }

  func addSubject() {
    Task {
      guard let id = try? await desk.door.newSubjectId() else { return }
      await does(Self.act(.addSubject, subject: id)) { [weak self] in self?.fresh = .subject(id) }
    }
  }

  /// One that never held a competency goes at once. Any other asks, and its competencies' scores are kept.
  func drop(_ subject: Door.SubjectId) { Task { await dropping(subject) } }
  func dropping(_ subject: Door.SubjectId) async {
    guard let dropped = try? await rules.dropSubject(classId, subject: subject) else {
      return talk.say(Labels.cantDeleteSubject)
    }
    guard let asks = dropped.asks else {
      talk.say(dropped.says)
      try? await read()
      return
    }
    await talk.ask(asks, isDanger: true) { [weak self] in
      guard let self else { return }
      _ = try? await rules.subjectRemoved(classId, subject: subject)
      try? await read()
    }
  }

  func competency(_ id: Door.CompetencyId) -> Door.ClassCompetency? { now?.map.competencies.first { $0.id == id } }

  private func save(_ typed: String, in box: Box) async throws -> String {
    let text = typed.trimmingCharacters(in: .whitespacesAndNewlines)
    switch box {
    case .name(let id): try await keeps(Self.act(.name, [id], text: text))
    case .code(let id): try await keeps(Self.act(.code, [id], text: text))
    case .words(let id): try await keeps(Self.act(.words, [id], text: text))
    case .folder(let id): try await keeps(Self.act(.folderName, folder: id, text: text))
    case .subject(let id): try await keeps(Self.act(.subjectName, subject: id, text: text))
    case .iCan(let id, let at):
      guard var lines = competency(id)?.iCan, lines.indices.contains(at) else { return "" }
      if text.isEmpty { lines.remove(at: at) } else { lines[at] = text }
      try await keeps(Self.act(.iCan, [id], lines: lines))
    case .newICan(let id):
      guard !text.isEmpty, let lines = competency(id)?.iCan else { return "" }
      try await keeps(Self.act(.iCan, [id], lines: lines + [text]))
    }
    try? await read()
    return ""
  }

  /// An I Can statement in another place, or gone.
  func place(iCan at: Int, of id: Door.CompetencyId, to: Int?) {
    guard var lines = competency(id)?.iCan, lines.indices.contains(at) else { return }
    let line = lines.remove(at: at)
    if let to {
      guard to >= 0, to <= lines.count, to != at else { return }
      lines.insert(line, at: to)
    }
    press(Self.act(.iCan, [id], lines: lines))
  }

  func save(levels typed: [Double: String], of id: Door.CompetencyId) {
    let words = typed.map { Door.LevelTyped(level: $0.key, words: $0.value) }
    Task {
      _ = try? await desk.door.saveLevelWords(classId, id: id, typed: words)
      try? await read()
    }
  }

  // MARK: Files

  /// "Science_8_competencies.csv", for the save panel.
  func file() async -> Door.BackupFile? {
    guard let map = now?.map, let name = try? await desk.door.readClassDetails(classId)?.name else { return nil }
    return try? await rules.competencyFile(name, map: map)
  }

  func take(_ file: URL) async {
    let isOpen = file.startAccessingSecurityScopedResource()
    defer { if isOpen { file.stopAccessingSecurityScopedResource() } }
    let name = file.lastPathComponent
    let data = try? Data(contentsOf: file)
    let text = data.flatMap { String(data: $0, encoding: .utf8) ?? String(data: $0, encoding: .windowsCP1252) } ?? ""
    let asked = Rules.ReviewAsked(classId: classId, courses: nil, fileName: name, text: text, picks: [])
    if (try? await rules.readReview(asked)) as Rules.ReviewNow?? ?? nil != nil {
      (review, doing) = (asked, .review)
    } else if let nothing = try? await rules.nothingIn(name) {
      talk.tell(nothing)
    }
  }

  /// Apply Changes. A review that moves a grade asks first.
  func apply(_ asked: Rules.ReviewAsked) async {
    await talk.ask(try await rules.askReview(asked)) { [weak self] in
      guard let self else { return }
      _ = try? await rules.saveReview(asked)
      (review, doing) = (nil, .list)
    }
  }
}
