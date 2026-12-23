import TeacherKit

/// A score by whose it is and on what work, with its column's row in Competencies.
struct ScoreAt: Equatable {
  let cell: Door.Cell
  let rowId: Door.RowId?
}

/// A cell of the grid by who and what it is, never by its row: a sort, a save or another device can move the rows at any
/// moment, and what is chosen or typed stays with its student (web/useChosen.ts).
enum Chosen: Equatable {
  case name(Door.StudentId)
  case score(ScoreAt)
}

extension GridShown {
  func chosen(at place: Rules.Place) -> Chosen? {
    let (row, column) = (Int(place.row), Int(place.column))
    guard sheet.rows.indices.contains(row) else { return nil }
    let student = sheet.rows[row].student.id
    guard column != GridLayout.name else { return .name(student) }
    guard layout.columns.indices.contains(column) else { return nil }
    let at = layout.columns[column]
    let piece = sheet.pieces[at.piece]
    let cell = Door.Cell(classId: classId, studentId: student, assessmentId: piece.assessment.id)
    return .score(ScoreAt(cell: cell, rowId: piece.columns[at.within].row?.rowId))
  }

  /// Where it is now. Nil when its student or its column is not on the page.
  func place(of chosen: Chosen?) -> Rules.Place? {
    let (student, column): (Door.StudentId, Int?)
    switch chosen {
    case nil: return nil
    case .name(let id): (student, column) = (id, GridLayout.name)
    case .score(let at): (student, column) = (at.cell.studentId, self.column(of: at))
    }
    guard let column, let row = sheet.rows.firstIndex(where: { $0.student.id == student }) else { return nil }
    return Rules.Place(row: Double(row), column: Double(column))
  }

  /// The work under a title, and the students on screen: what its menu acts on.
  func work(under column: Int) -> Rules.Work? {
    guard layout.columns.indices.contains(column) else { return nil }
    let piece = sheet.pieces[layout.columns[column].piece]
    return Rules.Work(classId: classId, assessmentId: piece.assessment.id, shown: sheet.rows.map(\.student.id))
  }

  private func column(of score: ScoreAt) -> Int? {
    layout.columns.firstIndex { at in
      let piece = sheet.pieces[at.piece]
      return piece.assessment.id == score.cell.assessmentId && piece.columns[at.within].row?.rowId == score.rowId
    }
  }
}
