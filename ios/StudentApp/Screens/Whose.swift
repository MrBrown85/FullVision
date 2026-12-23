import FullVisionKit
import StudentAPI
import SwiftUI

/// Whose each row's mark is on returned pair or group work (Whose, in the Kit): the page names the rows marked for this
/// student alone (row_owner.mine); every other row is the group's. Nothing is said when none of the piece's rows is
/// this student's alone.
extension Piece {
  func whose(_ row: ResultRow) -> Whose? {
    guard let mine = assessment.row_owner?.mine.map({ $0.lowercased() }), !mine.isEmpty else { return nil }
    let rows = result.rubric?.rows ?? result.competencies
    guard rows.contains(where: { mine.contains($0.id.lowercased()) }) else { return nil }
    return mine.contains(row.id.lowercased()) ? .you : .group
  }
}
