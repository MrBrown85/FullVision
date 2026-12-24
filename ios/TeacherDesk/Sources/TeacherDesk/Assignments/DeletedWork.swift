import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Recently Deleted: what was deleted in the last 30 days, newest first, with Restore.
struct DeletedWork: View {
  let classId: Door.ClassId
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @State private var rows: [Door.DeletedWork] = []
  /// Said in place of the rows.
  @State private var says = Labels.loading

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
    .task {
      guard let read = try? await desk.door.readDeleted(classId) else { return says = Labels.deletedOffline }
      (rows, says) = (read, Labels.nothingDeleted)
    }
  }

  private func restore(_ row: Door.DeletedWork) {
    rows.removeAll { $0.id == row.id }
    Task { _ = try? await desk.door.restoreDeleted(classId, id: row.id) }
  }
}
