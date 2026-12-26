import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// Reporting's lines in the Class menu. The first one comes with a divider over it.
struct ReportingActions: View {
  let desk: Desk

  var body: some View {
    Divider()
    Group {
      Button(Labels.writeComments) { open(isPrinting: false) }
      Button(Labels.printReports) { open(isPrinting: true) }
    }
    .disabled(desk.phase != .open || desk.classId == nil)
  }

  private func open(isPrinting: Bool) { (desk.isPrintingReports, desk.place) = (isPrinting, .page(.reporting)) }
}
