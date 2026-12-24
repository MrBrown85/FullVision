import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// Observations' lines in the Class menu. The first one comes with a divider over it.
struct ObservationsActions: View {
  let desk: Desk

  var body: some View {
    Divider()
    // From any page. On Observations its own box takes the keyboard.
    Button(Labels.addObservation) { desk.observe() }
      .keyboardShortcut("o", modifiers: [.command, .shift])
      .disabled(
        desk.phase != .open || desk.classId == nil || desk.isLocked || desk.isLeaving || desk.isReporting)
    Button(Labels.myStarters) { desk.place = .starters }.disabled(desk.phase != .open || desk.classId == nil)
  }
}
