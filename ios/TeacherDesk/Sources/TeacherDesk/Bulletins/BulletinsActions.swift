import SwiftUI
import TeacherKit

/// Bulletins' lines in the Class menu.
struct BulletinsActions: View {
  let desk: Desk
  @FocusedValue(\.bulletins) private var page
  @Environment(\.openURL) private var openURL

  var body: some View {
    Divider()
    line(Rules.BulletinsLabels.write, ["write": "1"]).disabled(page?.canWrite != true)
    line(Rules.BulletinsLabels.viewAsStudent, [:]).disabled(page?.mayViewAsStudent != true)
  }

  private func line(_ words: String, _ asks: KeyValuePairs<String, String>) -> some View {
    Button(words) { if let classId = desk.classId { openURL(classId.today("/bulletins", asks)) } }
  }
}
