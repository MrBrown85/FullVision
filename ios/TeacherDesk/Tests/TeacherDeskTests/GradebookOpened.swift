import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Demo Mode, with the Gradebook read for a grid 1200 points wide.
@MainActor
struct GradebookOpened {
  let desk: Desk
  let model: GradebookModel
  let classId: Door.ClassId

  var shown: GridShown { model.shown! }  // swiftlint:disable:this force_unwrapping

  /// The first column whose work is scored this way, and takes a typed score: work on a rubric opens its rubric.
  func column(_ scoring: Door.Scoring, onRubric: Bool = false) throws -> Int {
    try #require(
      shown.layout.columns.firstIndex {
        let work = shown.sheet.pieces[$0.piece].assessment
        return work.scoring == scoring && work.onRubric == onRubric
      })
  }

  func cell(_ row: Int, _ column: Int) -> Door.Cell {
    let piece = shown.sheet.pieces[shown.layout.columns[column].piece]
    return Door.Cell(
      classId: classId, studentId: shown.sheet.rows[row].student.id, assessmentId: piece.assessment.id)
  }

  func score(_ row: Int, _ column: Int) async throws -> Door.CellShown {
    let cell = cell(row, column)
    return try await desk.door.readCellShown(classId, studentId: cell.studentId, assessmentId: cell.assessmentId)
  }

  static func open(_ mac: OneMac, _ view: Rules.View = .scores) async throws -> GradebookOpened {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    let model = GradebookModel(desk)
    // On a busy Mac a test comes to read these later than a teacher has.
    (model.saysFor, model.tellsFor) = (.seconds(600), .seconds(600))
    model.room = 1200
    await model.read()
    if view != .scores {
      model.view = view
      await model.read()
    }
    _ = try #require(model.shown)
    return GradebookOpened(desk: desk, model: model, classId: try #require(desk.classId))
  }
}

/// The tests say a cell by its row and column on the sheet that is up.
extension GradebookModel {
  func choose(_ place: Rules.Place) {
    if let cell = shown?.chosen(at: place) { choose(cell) }
  }
  func choose(_ action: Rules.CellAction, at place: Rules.Place) {
    if case .score(let score)? = shown?.chosen(at: place) { choose(action, at: score) }
  }
  func cellMenu(at place: Rules.Place) async -> MenuAsked {
    guard case .score(let score)? = shown?.chosen(at: place) else { return MenuAsked() }
    return await cellMenu(at: score)
  }
  var boxPlace: Rules.Place? { shown?.place(of: box.map { .score($0.at) }) }
  var saidPlace: Rules.Place? { shown?.place(of: said.map { .score($0.at) }) }
}

extension GridShown {
  func over(_ row: Int, _ column: Int) -> GridOver {
    GridOver(chosen: chosen(at: Rules.Place(row: Double(row), column: Double(column))))
  }
}
