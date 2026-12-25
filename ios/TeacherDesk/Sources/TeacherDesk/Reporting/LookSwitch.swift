import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// Over the student list on Write Comments: all the class, or only those with a reason to look (app/Sidebar.tsx).
struct LookSwitch: View {
  let model: WriteCommentsModel
  let all: Int

  var body: some View {
    Picker(Labels.showStudents, selection: Bindable(model).isNarrowed) {
      Text("\(Labels.all) \(all)").tag(false)
      Text("\(Labels.needsLook) \(model.needingLook)").tag(true)
    }
    .pickerStyle(.segmented)
    .labelsHidden()
  }
}
