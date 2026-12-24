import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// Observations' lines in the Class menu. The first one comes with a divider over it.
struct ObservationsActions: View {
  let desk: Desk
  /// The page, while it is on screen.
  @FocusedValue(ObservationsModel.self) private var model
  @Environment(\.openURL) private var openURL

  var body: some View {
    Divider()
    Group {
      Button(Labels.addObservation) { Task { await model?.add() } }
      Button(Labels.searchAndEdit) { if let model { openURL(model.today) } }
    }
    .disabled(model == nil || desk.isLocked || desk.isLeaving || desk.isReporting)
    Button(Labels.myStarters) { desk.place = .starters }.disabled(desk.phase != .open || desk.classId == nil)
  }
}
