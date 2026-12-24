import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Recently Deleted: what was deleted in the last 30 days, newest first, with Restore and
/// Delete Forever.
struct DeletedWork: View {
  let classId: Door.ClassId
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @State private var rows: [Door.DeletedWork] = []
  /// Said in place of the rows.
  @State private var says = Labels.loading
  @State private var asked: MenuQuestion?

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(Labels.recentlyDeleted).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
      if rows.isEmpty { Text(says).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true) }
      ScrollView {
        VStack(spacing: Look.space2) {
          ForEach(rows) { row in
            HStack {
              VStack(alignment: .leading, spacing: 2) {
                Text(row.title).bold()
                Text("Deleted \(row.day) · \(row.left)").font(.callout).foregroundStyle(Look.text2)
              }
              Spacer(minLength: Look.space3)
              Button(Labels.deleteForever, role: .destructive) { ask(row) }
                .buttonStyle(.plain)
                .font(.system(size: Look.textSm, weight: .semibold))
                .foregroundStyle(Look.danger)
                .accessibilityLabel("\(Labels.deleteForever): \(row.title)")
              Button(Labels.restore) { restore(row) }.accessibilityLabel("\(Labels.restore) \(row.title)")
            }
          }
        }
      }
      .frame(maxHeight: .infinity)
      Button(Labels.doneButton) { dismiss() }
        .keyboardShortcut(.defaultAction)
        .frame(maxWidth: .infinity, alignment: .trailing)
    }
    .padding(Look.space5)
    .frame(width: 520, height: 420)
    .onExitCommand { dismiss() }
    .modifier(AsksFirst(asked: $asked))
    .task {
      guard let read = try? await desk.door.readDeleted(classId) else { return says = Labels.deletedOffline }
      (rows, says) = (read, Labels.nothingDeleted)
    }
  }

  private func ask(_ row: Door.DeletedWork) {
    Task {
      guard let question = try? await desk.door.rules.askForever(row) else { return }
      asked = MenuQuestion(
        question: MenuQuestion.Words(
          title: question.title, message: question.message, yes: question.yes, isDanger: question.isDanger)
      ) {
        rows.removeAll { $0.id == row.id }
        try? await desk.door.deleteForever(classId, work: row)
      }
    }
  }

  private func restore(_ row: Door.DeletedWork) {
    rows.removeAll { $0.id == row.id }
    Task { _ = try? await desk.door.restoreDeleted(classId, id: row.id) }
  }
}
