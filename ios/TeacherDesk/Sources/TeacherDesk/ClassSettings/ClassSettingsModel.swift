import Observation
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// One class's settings as they are on screen (features/class-settings). Looking at a class here opens it nowhere else.
@MainActor @Observable
final class ClassSettingsModel {
  let desk: Desk
  let classId: Door.ClassId
  private(set) var tabs: [Rules.ClassTab] = []
  private(set) var details: Door.ClassDetails?
  private(set) var header = ""
  private(set) var mayChange = false
  /// The class is known not to be theirs, or gone.
  private(set) var isGone = false
  private(set) var blocks: [Rules.BlockChoice] = []
  /// A block typed beside the choices, and the choice shown as on.
  private(set) var otherBlock = ""
  private(set) var blockOn = ""
  private(set) var isTrying = false
  /// A new grade level that would move a grade, until it is answered.
  var askingGrade: (typed: String, asks: Rules.SettingsQuestion)?
  let boxes = SavedBoxes<Door.TypedDetail>()
  @ObservationIgnored private var longestBlock = 0

  init(_ desk: Desk, _ classId: Door.ClassId) {
    (self.desk, self.classId) = (desk, classId)
    boxes.save = { [weak self] in await self?.save($1, as: $0) ?? "" }
  }

  func read() async throws {
    let (door, rules) = (desk.door, desk.door.rules)
    if tabs.isEmpty {
      tabs = try await rules.classTabs()
      blocks = try await rules.blockChoices()
      longestBlock = Int(try await rules.longestBlock())
    }
    guard let now = try await door.readClassDetails(classId) else {
      // A class just made was given its own id by the server.
      let rows = try await rules.readClassRows()
      guard let named = rows.first(where: { $0.details.firstId == classId.rawValue })?.details.id else {
        return isGone = true
      }
      if case .classSettings(classId, let tab) = desk.place { desk.place = .classSettings(named, tab: tab) }
      return
    }
    let line = try await rules.readClassHeader(classId)
    let access = try await door.accessTo(classId)
    let other = try await rules.otherBlock(now.block)
    let on = try await rules.blockChosen(now.block, typedBeside: other)
    guard !Task.isCancelled else { return }
    (isGone, header, mayChange) = (false, line, access == .manage)
    (details, otherBlock, blockOn) = (now, other, on)
  }

  /// Brings the class to this device, and the rest of the list with it. Looking at a class here, archived or not, keeps
  /// its photos another year. Every figure here is the year so far.
  func look() async {
    try? await desk.door.showYear(classId)
    try? await desk.door.noteOpened(classId)
    try? await desk.door.readClassesIn(classId)
  }

  func tryAgain() {
    guard !isTrying else { return }
    isTrying = true
    Task {
      try? await desk.door.readClassAgain(classId)
      isTrying = false
    }
  }

  func saved(_ detail: Door.TypedDetail) -> String {
    switch detail {
    case .name: details?.name ?? ""
    case .grade: details?.grade ?? ""
    case .block: otherBlock
    case .description: details?.description ?? ""
    case .lateWork: details?.lateWork ?? ""
    }
  }

  func pick(block: String) {
    boxes.putBack(.block)
    Task { _ = await save(block, as: .block) }
  }

  /// The teacher said yes. Until then the saved one is back in its box.
  func changeGrade(to typed: String) {
    Task {
      _ = try? await desk.door.saveClassDetail(classId, detail: .grade, typed: typed)
      try? await read()
    }
  }

  private func save(_ typed: String, as detail: Door.TypedDetail) async -> String {
    let text = detail == .block ? String(typed.prefix(longestBlock)) : typed
    do {
      if detail == .grade, let asks = try await desk.door.rules.askGradeLevel(classId, typed: text) {
        askingGrade = (text, asks)
        return ""
      }
      switch try await desk.door.saveClassDetail(classId, detail: detail, typed: text) {
      case .blankName: return Labels.needsName
      case .notAllowed: return Labels.cantChange
      case nil:
        try? await read()
        return ""
      }
    } catch { return Labels.notSaved }  // It never reached the data layer: the words stay in the box.
  }
}
