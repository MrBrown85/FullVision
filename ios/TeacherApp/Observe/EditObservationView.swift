import FullVisionKit
import SwiftUI

/// An observation opened from the feed, to change or delete (teacher-mobile/tab-observe.ts, presentEditObsSheet).
struct EditObservationView: View {
  let card: ObsCard
  let delete: (ObsCard) -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var options = ObsOptions()
  @State private var text = ""
  @State private var kind: String?
  @State private var context: String?
  @State private var tags: [String] = []

  var body: some View {
    NavigationStack {
      Form {
        if let quoted = card.quoted { Section { Message(text: Self.notice(quoted)) } }
        Section { TypeChoices(kind: $kind) }
        Section {
          TextField("What did you notice?", text: $text, axis: .vertical).lineLimit(3...)
            .accessibilityLabel("Observation")
          SpeakButton { text = joined(text, $0) }
        }
        Section {
          // An observation from a reflection keeps its context for good.
          if card.fromReflection {
            LabeledContent("Context") { Text("From a reflection. Not used in reports.") }
          } else {
            ContextMenu(context: $context, choices: options.contexts)
          }
        }
        TagRows(tags: $tags, options: options)
        Section {
          Button("Delete Observation", systemImage: "trash", role: .destructive) {
            dismiss()
            delete(card)
          }
          .foregroundStyle(Color.missing)
        }
      }
      .navigationTitle(card.name).navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Save") { Task { await save() } }
            .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
      }
    }
    .onAppear {
      (text, kind, context, tags) = (card.text, card.sentiment, card.contextKey, card.tags.map(\.key))
    }
    .task {
      if let cid = teacher.classID { options = await teacher.engine.options(cid) ?? options }
    }
  }

  private static func notice(_ quoted: String) -> String {
    let lead = quoted == "Quoted" ? "Quoted in a report" : quoted
    return "\(lead). Changes here show in \(quoted.contains("Reports ") ? "those reports" : "that report")."
  }

  private func save() async {
    await teacher.editObservation(card, ObsChanges(text: text, sentiment: kind, context: context, dims: tags))
    dismiss()
  }
}
