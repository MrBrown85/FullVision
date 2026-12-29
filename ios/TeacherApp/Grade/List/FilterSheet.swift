import FullVisionKit
import SwiftUI
import TeacherKit

/// Status, Date, Category and Module. Each tap changes the list behind the sheet at once, and is kept for the class.
struct FilterSheet: View {
  /// Called after each change: whether any filter is on.
  let changed: (Bool) -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var parts: [Rules.PhoneFilterPart] = []

  var body: some View {
    NavigationStack {
      List(parts, id: \.name) { part in
        Section(part.name) {
          ForEach(part.choices) { choice in
            Button {
              Task { await set { try await $0.filterPicked($1, part: choice.part, id: choice.id) } }
            } label: {
              HStack {
                Text(choice.name).foregroundStyle(Color.ink)
                Spacer()
                if choice.isOn { Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Color.action) }
              }
              .contentShape(.rect)
            }
            .accessibilityAddTraits(choice.isOn ? .isSelected : [])
          }
        }
      }
      .navigationTitle("Filter")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button("Clear All") { Task { await set { try await $0.filterCleared($1) } } }
        }
        ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
      }
    }
    .halfSheet()
    .task {
      guard let openClass = teacher.openClass else { return }
      parts = (try? await teacher.door.rules.readFilterParts(openClass)) ?? []
    }
  }

  private func set(_ change: (Rules, Door.ClassId) async throws -> [Rules.PhoneFilterPart]) async {
    guard let openClass = teacher.openClass, let now = try? await change(teacher.door.rules, openClass) else { return }
    parts = now
    changed(parts.contains { $0.choices.contains(where: \.isOn) })
  }
}
