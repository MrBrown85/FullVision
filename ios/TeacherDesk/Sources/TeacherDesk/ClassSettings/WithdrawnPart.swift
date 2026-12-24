import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// The students who left, under the table, with everything of theirs kept (features/class-settings/web/WithdrawnList.tsx).
/// Delete Permanently opens today's page, until Colin has looked at the delete here.
struct WithdrawnPart: View {
  let model: ClassStudentsModel
  let today: URL

  var body: some View {
    if !model.withdrawn.isEmpty {
      VStack(alignment: .leading, spacing: Look.space2) {
        Text("\(Labels.withdrawn) (\(model.withdrawn.count))").bold().accessibilityAddTraits(.isHeader)
        Text(Labels.withdrawnHelp).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        ForEach(model.withdrawn, id: \.student.id) { one in
          HStack(spacing: Look.space3) {
            Text(one.student.name).bold()
            Text(one.student.number).monospacedDigit()
            Text(one.when)
            Spacer(minLength: 0)
            WithdrawnRecords(model: model, student: one.student)
            Button(Labels.reenrol) { model.reenrol(one.student.id) }
              .accessibilityLabel("\(Labels.reenrol) \(one.student.name)")
            Link(Labels.deletePermanently, destination: today).foregroundStyle(Look.danger)
          }
          .buttonStyle(.link)
        }
      }
      .font(.system(size: Look.textBase))
      .padding(Look.space4)
      .frame(maxWidth: .infinity, alignment: .leading)
      .modifier(Paper())
    }
  }
}

/// A CSV of their scores and observations, saved where the teacher says.
private struct WithdrawnRecords: View {
  let model: ClassStudentsModel
  let student: Door.Withdrawn
  @Environment(\.savePanel) private var savePanel
  @State private var words = Labels.downloadRecords
  @State private var isAsking = false

  var body: some View {
    Button(words) {
      isAsking = true
      Task {
        let file =
          (try? await model.desk.door.withdrawnRecords(model.classId, studentId: student.id)) ?? nil
        isAsking = false
        guard let file else { return words = Labels.tryAgain }
        await savePanel.save(file.name, Data(file.text.utf8))
      }
    }
    .disabled(isAsking)
    .accessibilityLabel("\(words) \(student.name)")
  }
}

/// After an import: what it did, who has a blank to fill in, and what comes next (web/ImportDone.tsx). Undo This Import
/// is not here: it waits for Colin's review.
struct ImportDonePanel: View {
  let model: ClassStudentsModel
  let done: Rules.ImportDone
  private typealias Import = Rules.ClassSettingsImportLabels

  var body: some View {
    HStack(alignment: .top) {
      VStack(alignment: .leading, spacing: Look.space2) {
        Text("✓ \(done.title)").font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
        if !done.says.isEmpty { Text(done.says) }
        if !done.blanks.isEmpty {
          HStack(alignment: .firstTextBaseline) {
            Text(done.blanks).fixedSize(horizontal: false, vertical: true)
            Button(model.isOnlyBlanks ? Import.showAll : Import.showThem) { model.isOnlyBlanks.toggle() }
              .buttonStyle(.link)
          }
        }
        HStack {
          Text(Import.next).foregroundStyle(Look.text2)
          Button(Import.printCards) { open("student-page") }
          Button(Import.setUpGrading) { open("grading") }
        }
      }
      Spacer(minLength: 0)
      Button {
        model.imported = nil
      } label: {
        Image(systemName: "xmark")
      }
      .buttonStyle(.plain)
      .accessibilityLabel(Import.close)
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space4)
    .modifier(Paper())
    .spoken(done.title)
  }

  private func open(_ tab: String) { model.desk.place = .classSettings(model.classId, tab: tab) }
}
