import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The Student page's lines in the Class menu. The first one comes with a divider over it.
struct StudentActions: View {
  let desk: Desk
  /// The Student page, while it is on screen.
  @FocusedValue(StudentModel.self) private var model
  @Environment(\.openURL) private var openURL

  var body: some View {
    let shown = model?.shown
    Divider()
    Button(Labels.previous) { model?.go(to: shown?.before) }.disabled(shown?.before == nil)
    Button(Labels.next) { model?.go(to: shown?.after) }.disabled(shown?.after == nil)
    Button(Labels.viewAsStudent) { open(shown?.todayPage) }.disabled(shown?.figures.hasStudentPage != true)
    Button(Labels.editStudent) { open(shown?.todayPage) }.disabled(shown == nil)
    Button(Labels.writeComments) { open(shown?.comments) }.disabled(shown == nil)
  }

  private func open(_ address: String?) {
    if let address { openURL(Today.page(address)) }
  }
}
