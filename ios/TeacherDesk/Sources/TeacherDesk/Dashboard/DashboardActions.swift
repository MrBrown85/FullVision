import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The Dashboard's lines in the Class menu. The first one comes with a divider over it.
struct DashboardActions: View {
  let desk: Desk
  /// The Dashboard, while it is the page on screen.
  @FocusedValue(DashboardModel.self) private var dashboard
  @Environment(\.openURL) private var openURL

  var body: some View {
    Divider()
    Button(Labels.toGrade) { dashboard?.grade(openURL) }.disabled(dashboard?.canGrade != true)
    Button(Labels.missingAndLate) { dashboard?.openMissing() }.disabled(dashboard?.hasCards != true)
    Button(Labels.classSettings) { if let id = desk.classId { desk.place = .classSettings(id, tab: "details") } }
      .disabled(desk.phase != .open || desk.classId == nil)
  }
}
