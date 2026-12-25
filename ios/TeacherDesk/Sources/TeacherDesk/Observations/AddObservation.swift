import SwiftUI
import TeacherKit

/// Add Observation: what the teacher noticed about a student, in a sheet over the page (web/AddObservation.tsx).
struct AddObservation: View {
  let note: Observing
  @Environment(\.shutsBox) private var dismiss

  private typealias Labels = Rules.ObservationsLabels

  var body: some View {
    VStack(spacing: 0) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        Text(Labels.addObservation).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
        Text(note.about).foregroundStyle(.secondary).lineLimit(1)
        Spacer(minLength: 0)
      }
      .padding(Look.space4)
      Divider()
      NoteStrip(note: note) { dismiss() }
        .padding(Look.space4)
        // What the shorthand offers lies over the foot.
        .zIndex(1)
      Divider()
      HStack {
        Spacer()
        Button(Labels.close, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
      }
      .padding(Look.space4)
    }
    .frame(width: 640)
    .modifier(AsksPassword(isOverSheet: true))
    .onChange(of: note.isDone) { if note.isDone { dismiss() } }
  }
}
