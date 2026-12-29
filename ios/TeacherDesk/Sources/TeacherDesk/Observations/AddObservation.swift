import SwiftUI
import TeacherKit

/// Add Observation: what the teacher noticed about a student, in a sheet over the page (web/AddObservation.tsx).
struct AddObservation: View {
  let note: Observing
  @Environment(\.shutsBox) private var dismiss

  private typealias Labels = Rules.ObservationsLabels

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .top, spacing: Look.space3) {
        VStack(alignment: .leading, spacing: 0) {
          Text(Labels.addObservation).font(.system(size: Look.textMd, weight: .bold)).accessibilityAddTraits(.isHeader)
          Text(note.about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).lineLimit(1)
        }
        Spacer(minLength: 0)
        Button(Labels.close, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
      }
      NoteStrip(note: note) { dismiss() }
    }
    .padding(EdgeInsets(top: 14, leading: Look.space4, bottom: Look.space4, trailing: Look.space4))
    .frame(width: 560)
    .modifier(AsksPassword(isOverSheet: true))
    .onChange(of: note.isDone) { if note.isDone { dismiss() } }
  }
}
