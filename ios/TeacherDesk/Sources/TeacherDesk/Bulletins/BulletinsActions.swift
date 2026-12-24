import SwiftUI
import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// Bulletins' lines in the Class menu. The first one comes with a divider over it.
struct BulletinsActions: View {
  let desk: Desk
  /// The page, while it is on screen.
  @FocusedValue(BulletinsModel.self) private var model
  @Environment(\.openURL) private var openURL

  var body: some View {
    Divider()
    // From any page: it opens Bulletins with the box open.
    Button("\(Labels.writeTo) \(name)…") { desk.openBulletins(.write) }
      .keyboardShortcut("b", modifiers: [.command, .shift])
      .disabled(desk.phase != .open || desk.classId == nil || desk.isLocked || model?.canWrite == false)
    Button(Labels.viewAsStudent) { if let model { openURL(model.classId.today("/bulletins")) } }
      .disabled(model?.shown?.mayViewAsStudent != true)
  }

  private var name: String { desk.classes.first { $0.id == desk.classId }?.name ?? "" }
}
