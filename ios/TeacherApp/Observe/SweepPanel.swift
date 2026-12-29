import FullVisionKit
import SwiftUI
import TeacherKit

/// The open student in Sweep: a kind, a starter or their own words, then Save and Next or Skip.
struct SweepPanel: View {
  let tile: Rules.SweepTile
  /// The starters as they stand, so the panel is its full height at once and scrolls to the top.
  let plain: Rules.PhoneStarters?
  let save: (Door.NewStarter) async -> Void
  let skip: () async -> Void
  @Environment(Teacher.self) private var teacher
  @State private var sorted: Rules.PhoneStarters?
  @State private var kind: Door.ObservationType?
  /// The kind tapped, whose starters come first.
  @State private var first: Door.ObservationType?
  @State private var chosen: Door.Starter?
  @State private var writing = false
  @State private var text = ""
  @State private var saving = false

  var body: some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        Text(tile.name).font(.title3.bold()).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
        TypeChoices(kind: Binding(get: { kind }, set: { (kind, first) = ($0, $0) }))
        ForEach((sorted ?? plain)?.starters ?? [], id: \.starter.id) { row($0) }
        if writing {
          TextField("What did you notice?", text: $text, axis: .vertical).lineLimit(3...).modifier(Field())
            .accessibilityLabel("Observation")
          SpeakButton { text = joined(text, $0) }
        } else {
          Button("Write Instead…") { (writing, text) = (true, chosen?.text ?? "") }
            .buttonStyle(.borderedProminent).tint(Color(hex: 0xE5E5EA)).foregroundStyle(Color.ink)
        }
        if let chosen, !chosen.tags.isEmpty {
          Flow(spacing: 6) { ForEach(chosen.tags) { TagChip(label: $0.name) } }
        }
        BigButton("Save and Next", systemImage: "arrow.right", prominent: true, busy: saving) {
          saving = true
          Task {
            await save(words)
            saving = false
          }
        }
        .disabled(words.text.isEmpty)
        BigButton(tile.isSkipped ? "Undo Skip" : "Skip", systemImage: "forward") { Task { await skip() } }
          .tint(Color.ink)
      }
    }
    .task(id: first) { sorted = first == nil ? nil : await teacher.starters(first: first) }
  }

  private var words: Door.NewStarter {
    let typed = writing ? text : chosen?.text ?? ""
    return Door.NewStarter(
      text: typed.trimmingCharacters(in: .whitespacesAndNewlines), type: kind, context: chosen?.context,
      tagIds: chosen?.tags.map(\.id) ?? [])
  }

  private func row(_ row: Rules.PhoneStarter) -> some View {
    let starter = row.starter
    let isOn = chosen?.id == starter.id
    return Button {
      chosen = isOn ? nil : starter
      // A starter's own kind preselects the kind button.
      if !isOn {
        kind = starter.type ?? kind
        if writing && text.trimmingCharacters(in: .whitespaces).isEmpty { text = starter.text }
      }
    } label: {
      StarterRow(row: row)
        .padding(8).frame(minHeight: 44)
        .background(isOn ? Color.said : .clear, in: .rect(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).stroke(isOn ? Color.action : Color.hairline) }
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}
