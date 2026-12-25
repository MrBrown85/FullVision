import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// The students who left, under the table, with everything of theirs kept (features/class-settings/web/WithdrawnList.tsx).
struct WithdrawnPart: View {
  let model: ClassStudentsModel
  @State private var going: Going?

  struct Going: Identifiable {
    let student: Door.Withdrawn
    let asks: Rules.StudentDeletion
    var id: Door.StudentId { student.id }
  }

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
            Button(Labels.deletePermanently) {
              Task {
                if let asks = await model.askToDelete(one.student.id) {
                  going = Going(student: one.student, asks: asks)
                }
              }
            }
            .foregroundStyle(Look.danger)
            .accessibilityLabel("\(Labels.deletePermanently) \(one.student.name)")
          }
          .buttonStyle(.blueWords)
        }
      }
      .font(.system(size: Look.textBase))
      .padding(Look.space4)
      .frame(maxWidth: .infinity, alignment: .leading)
      .modifier(Paper())
      .sheet(item: $going) { DeleteStudent(model: model, going: $0) }
    }
  }
}

/// The last word before a student is deleted for good, with a copy of their records to keep first.
private struct DeleteStudent: View {
  let model: ClassStudentsModel
  let going: WithdrawnPart.Going
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(going.asks.title).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
      Text(going.asks.words)
      Notice {
        Text(Labels.keepCopy).bold()
        Text(going.asks.keep)
        WithdrawnRecords(model: model, student: going.student).buttonStyle(.blueWords)
      }
      HStack {
        Spacer(minLength: 0)
        // Return keeps the student, as the box opens on Cancel.
        Button(Labels.cancel) { dismiss() }.keyboardShortcut(.defaultAction)
        Button(going.asks.yes, role: .destructive) {
          dismiss()
          model.deleteForGood(going.student.id)
        }
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .font(.system(size: Look.textBase))
    .padding(Look.space5)
    .frame(width: 520)
    .onExitCommand { dismiss() }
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
        if await savePanel.save(file.name, Data(file.text.utf8)) { words = Labels.downloaded }
      }
    }
    .disabled(isAsking)
    .accessibilityLabel("\(words) \(student.name)")
  }
}

/// After an import: what it did, who has a blank to fill in, and what comes next (web/ImportDone.tsx).
struct ImportDonePanel: View {
  let model: ClassStudentsModel
  let done: Rules.ImportDone
  private typealias Import = Rules.ClassSettingsImportLabels
  @State private var isUndoing = false

  var body: some View {
    HStack(alignment: .top) {
      VStack(alignment: .leading, spacing: Look.space2) {
        Text("✓ \(model.undone == nil ? done.title : Import.undone)").font(
          .system(size: Look.textLg, weight: .semibold)
        ).accessibilityAddTraits(.isHeader)
        if let undone = model.undone { Text(undone) } else { next }
      }
      Spacer(minLength: 0)
      Button {
        model.imported = nil
      } label: {
        Image(systemName: "xmark")
      }
      .buttonStyle(.bare)
      .accessibilityLabel(Import.close)
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space4)
    .modifier(Paper())
    .spoken(model.undone ?? done.title)
  }

  @ViewBuilder private var next: some View {
    if !done.says.isEmpty { Text(done.says) }
    if !done.blanks.isEmpty {
      HStack(alignment: .firstTextBaseline) {
        Text(done.blanks).fixedSize(horizontal: false, vertical: true)
        Button(model.isOnlyBlanks ? Import.showAll : Import.showThem) { model.isOnlyBlanks.toggle() }
          .buttonStyle(.blueWords)
      }
    }
    HStack {
      Text(Import.next).foregroundStyle(Look.text2)
      Button(Import.printCards) { open("student-page") }
      Button(Import.setUpGrading) { open("grading") }
      if !done.addedIds.isEmpty {
        Button(Import.undo) {
          isUndoing = true
          Task { await model.undoImport(done) }
        }
        .buttonStyle(.blueWords)
        .disabled(isUndoing)
      }
    }
  }

  private func open(_ tab: String) { model.desk.place = .classSettings(model.classId, tab: tab) }
}
