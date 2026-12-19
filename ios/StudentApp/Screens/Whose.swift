import FullVisionKit
import StudentAPI
import SwiftUI

/// Whose each row's mark is on returned pair or group work (s/row-owner.ts): a teacher can mark some rows for each
/// student and the rest once for the group. The page names the rows marked for this student alone (row_owner.mine);
/// every other row is the group's. Nothing is said when none of the piece's rows is this student's alone.
enum Whose {
  case you, group
}

extension Piece {
  func whose(_ row: ResultRow) -> Whose? {
    guard let mine = assessment.row_owner?.mine.map({ $0.lowercased() }), !mine.isEmpty else { return nil }
    let rows = result.rubric?.rows ?? result.competencies
    guard rows.contains(where: { mine.contains($0.id.lowercased()) }) else { return nil }
    return mine.contains(row.id.lowercased()) ? .you : .group
  }
}

/// The line under a row's name: You, or Your Group.
struct WhoseLine: View {
  let whose: Whose?

  var body: some View {
    if let whose {
      Label(whose == .you ? "You" : "Your Group", systemImage: whose == .you ? "person" : "person.2")
        .font(.subheadline)
        .foregroundStyle(Color.ink2)
        .accessibilityLabel(whose == .you ? "Marked for you" : "Marked for your group")
    }
  }
}
