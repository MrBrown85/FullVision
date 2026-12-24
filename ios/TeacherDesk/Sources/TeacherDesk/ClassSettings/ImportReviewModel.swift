import Observation
import TeacherKit

/// A class list being checked. What the teacher does to it is kept here, in order, and the page rules answer with all the
/// review shows (features/class-settings/model/importNow.ts). Nothing is saved until Add or Save, and all of it goes when
/// that is pressed or it is cancelled.
@MainActor @Observable
final class ImportReviewModel {
  struct Box: Hashable {
    let line: Double
    let what: Rules.FixKind
  }

  let fileName: String
  private(set) var shown: Rules.ImportNow?
  /// What is typed in the boxes that fix a row, until each is left.
  var typed: [Box: String] = [:]
  private(set) var isSaving = false
  private var asked: Rules.ImportAsked
  private let desk: Desk
  @ObservationIgnored private var turn: Task<Void, Never>?

  init(_ desk: Desk, _ classId: Door.ClassId, _ read: ClassListFile.Read) {
    (self.desk, fileName) = (desk, read.fileName)
    asked = Rules.ImportAsked(
      classId: classId, text: read.text, readings: [], fixes: [], ticks: [], answers: [],
      // Choose the Name Column goes to the columns.
      isChecking: read.card.kind == .noNames)
  }

  /// The class as it now is, and the file as it is now read.
  func read() async {
    let from = asked
    guard let now = try? await desk.door.rules.readImport(from), from == asked, !Task.isCancelled else { return }
    if shown != now { shown = now }
  }

  private func change(_ edit: (inout Rules.ImportAsked) -> Void) {
    guard !isSaving else { return }
    edit(&asked)
    let last = turn
    turn = Task {
      await last?.value
      await read()
    }
  }

  func check() { change { $0.isChecking = true } }

  /// '' leaves the column out.
  func read(_ column: Int, as field: String) {
    change { $0.readings.append(Rules.ImportReading(column: Double(column), holds: field, dates: nil)) }
  }
  func order(_ column: Int, _ first: Rules.DateFirst) {
    change { $0.readings.append(Rules.ImportReading(column: Double(column), holds: "", dates: first)) }
  }

  func fix(_ box: Box, _ text: String) {
    change { $0.fixes.append(Rules.ImportFix(line: box.line, what: box.what, text: text)) }
  }

  /// A box that fixes a row has been left.
  func leave(_ box: Box, was: String) {
    guard let text = typed.removeValue(forKey: box)?.trimmingCharacters(in: .whitespaces), text != was else { return }
    fix(box, text)
  }

  func tick(_ keys: [String], _ isOn: Bool) {
    change { $0.ticks += keys.map { Rules.ImportTick(key: $0, isOn: isOn) } }
  }
  func answer(_ line: Double, _ answer: Rules.RowAnswer) {
    change { $0.answers.append(Rules.ImportAnswer(line: line, answer: answer)) }
  }

  /// Saves what is ticked, once. Nil when nothing was saved, and the review stays. What is still in a box counts.
  func save() async -> Rules.ImportDone? {
    guard !isSaving else { return nil }
    for (box, text) in typed { fix(box, text.trimmingCharacters(in: .whitespaces)) }
    typed = [:]
    await turn?.value
    guard shown?.foot.mayGo == true else { return nil }
    isSaving = true
    let done = (try? await desk.door.rules.importSaved(asked)) ?? nil
    isSaving = false
    return done
  }
}
