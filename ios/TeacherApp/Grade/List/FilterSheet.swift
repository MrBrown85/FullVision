import FullVisionKit
import SwiftUI

/// Status, Date, Category and Module. Each tap changes the list behind the sheet at once, and is kept for the class.
struct FilterSheet: View {
  /// Called after each change: whether any filter is on.
  let changed: (Bool) -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var parts: [FilterPart] = []

  var body: some View {
    NavigationStack {
      List(parts) { part in
        Section(part.title) {
          ForEach(part.choices) { choice in
            Button {
              Task { set(await teacher.grade("pickFilter", choice.kind, choice.value)) }
            } label: {
              HStack {
                Text(choice.title).foregroundStyle(Color.ink)
                Spacer()
                if choice.on { Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Color.action) }
              }
              .contentShape(.rect)
            }
            .accessibilityAddTraits(choice.on ? .isSelected : [])
          }
        }
      }
      .navigationTitle("Filter")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button("Clear All") { Task { set(await teacher.grade("clearFilters")) } }
        }
        ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
      }
    }
    .presentationDetents([.medium, .large])
    .task { parts = await teacher.grade("filters") ?? [] }
  }

  private func set(_ now: [FilterPart]?) {
    parts = now ?? parts
    changed(parts.contains { $0.choices.contains(where: \.on) })
    teacher.changed()
  }
}
