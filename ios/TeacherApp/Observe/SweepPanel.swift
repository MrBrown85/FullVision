import FullVisionKit
import SwiftUI

/// The open student in Sweep: a kind, a starter or their own words, then Save and Next or Skip.
struct SweepPanel: View {
  let tile: SweepTile
  /// The starters as they stand, so the panel is its full height at once and scrolls to the top.
  let plain: Starters
  let save: (ObsDraft) async -> Void
  let skip: () async -> Void
  @Environment(Teacher.self) private var teacher
  @State private var sorted: Starters?
  @State private var kind: String?
  /// The kind tapped, whose starters come first.
  @State private var first: String?
  @State private var chosen: Starter?
  @State private var writing = false
  @State private var text = ""
  @State private var saving = false

  var body: some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        Text(tile.full).font(.title3.bold()).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
        TypeChoices(kind: Binding(get: { kind }, set: { (kind, first) = ($0, $0) }))
        ForEach((sorted ?? plain).items) { starter in row(starter) }
        if writing {
          TextField("What did you notice?", text: $text, axis: .vertical).lineLimit(3...).modifier(Field())
            .accessibilityLabel("Observation")
          SpeakButton { text = joined(text, $0) }
        } else {
          Button("Write Instead…") { (writing, text) = (true, chosen?.text ?? "") }
            .buttonStyle(.borderedProminent).tint(Color(hex: 0xE5E5EA)).foregroundStyle(Color.ink)
        }
        if let chosen, !chosen.tags.isEmpty {
          Flow(spacing: 6) { ForEach(chosen.tags, id: \.key) { TagChip(label: $0.label) } }
        }
        BigButton("Save and Next", systemImage: "arrow.right", prominent: true, busy: saving) {
          saving = true
          Task {
            await save(draft)
            saving = false
          }
        }
        .disabled(draft.text.isEmpty)
        BigButton(tile.skipped ? "Undo Skip" : "Skip", systemImage: "forward") { Task { await skip() } }
          .tint(Color.ink)
      }
    }
    .task(id: first) { sorted = first == nil ? nil : await teacher.engine.starters(kind: first) }
  }

  private var draft: ObsDraft {
    let words = writing ? text : chosen?.text ?? ""
    return ObsDraft(
      students: [tile.id], text: words.trimmingCharacters(in: .whitespacesAndNewlines), sentiment: kind,
      context: chosen?.context, tags: chosen?.dims ?? [])
  }

  private func row(_ starter: Starter) -> some View {
    let isOn = chosen?.key == starter.key
    return Button {
      chosen = isOn ? nil : starter
      // A starter's own kind preselects the kind button.
      if !isOn {
        kind = starter.sentiment ?? kind
        if writing && text.trimmingCharacters(in: .whitespaces).isEmpty { text = starter.text }
      }
    } label: {
      StarterRow(starter: starter)
        .padding(8).frame(minHeight: 44)
        .background(isOn ? Color.said : .clear, in: .rect(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).stroke(isOn ? Color.action : Color.hairline) }
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}
