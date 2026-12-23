#if os(macOS)
import SwiftUI
import TeacherKit

/// What goes with the note: its type, tags, context and links.
struct NoteDetails: View {
  let note: Observing
  @State private var isNaming = false
  @State private var newTag = ""

  private typealias Labels = Rules.ObservationsLabels

  var body: some View {
    Form {
      LabeledContent(Labels.type) {
        HStack(spacing: Look.space2) {
          ForEach(note.shown.types) { type in
            Toggle(type.name, isOn: isOn(type.id)).toggleStyle(.button).tint(colour(type.id))
          }
        }
      }
      LabeledContent(Labels.tags) { tags }
      Picker(Labels.context, selection: bound(\.note.context)) {
        Text(Labels.none).tag(Rules.ObservationContext?.none)
        ForEach(note.shown.contexts) { Text($0.name).tag(Optional($0.id)) }
      }
      Picker(Labels.assessment, selection: bound(\.note.assessmentId)) {
        Text(Labels.none).tag(Door.AssessmentId?.none)
        ForEach(note.shown.work) { Text($0.name).tag(Optional($0.id)) }
      }
      // The work it was opened on stays.
      .disabled(note.draft.about.workId != nil)
      Picker(Labels.competency, selection: bound(\.note.mapLineId)) {
        Text(Labels.none).tag(Door.RowId?.none)
        ForEach(note.shown.map, id: \.self) { section in
          Section(section.name) { ForEach(section.lines) { Text($0.name).tag(Optional($0.id)) } }
        }
      }
    }
    .formStyle(.columns)
    .alert(Labels.newTag, isPresented: $isNaming) {
      TextField(Labels.newTag, text: $newTag)
      Button(Labels.addTag) { note.makeTag(newTag) }
      Button(Shared.cancel, role: .cancel) {}
    }
  }

  private var tags: some View {
    Wrapping(across: 6, down: 6) {
      ForEach(note.shown.tags.flatMap(\.tags).filter { note.draft.note.tagIds.contains($0.id) }) { tag in
        NoteChip(name: tag.name, colour: Look.given(tag.colour)) { toggle(tag.id) }
      }
      Menu(Labels.addTag) {
        ForEach(note.shown.tags, id: \.self) { group in
          Section(group.name) {
            ForEach(group.tags) { tag in
              Toggle(
                tag.name,
                isOn: Binding {
                  note.draft.note.tagIds.contains(tag.id)
                } set: { _ in
                  toggle(tag.id)
                })
            }
          }
        }
        Divider()
        Button("\(Labels.newTag)…") {
          newTag = ""
          isNaming = true
        }
      }
      .fixedSize()
    }
  }

  private func toggle(_ id: Door.TagId) { note.change { $0.note.tagIds.toggle(id) } }

  private func bound<Value>(_ part: WritableKeyPath<Rules.Draft, Value>) -> Binding<Value> {
    Binding {
      note.draft[keyPath: part]
    } set: { value in
      note.change { $0[keyPath: part] = value }
    }
  }

  private func isOn(_ type: Rules.ObservationType) -> Binding<Bool> {
    Binding {
      note.draft.note.type == type
    } set: { isOn in
      note.change { $0.note.type = isOn ? type : nil }
    }
  }

  /// The web's colours for them (web/TypeChips.module.css).
  private func colour(_ type: Rules.ObservationType) -> Color {
    switch type {
    case .strength: Look.score3
    case .growth: Look.active
    case .concern: Look.score2
    case .note: Look.obsNoteEdge
    }
  }
}

/// The students a note begun from a list is about. The teacher can take some off, and add others.
struct NoteStudents: View {
  let note: Observing

  private var chosen: [Door.StudentId] { note.draft.studentIds }

  var body: some View {
    ScrollView {
      Wrapping(across: 6, down: 6) {
        ForEach(note.shown.everyone.filter { chosen.contains($0.id) }) { student in
          NoteChip(name: student.name, colour: nil) { toggle(student.id) }
        }
        Menu(Rules.ObservationsLabels.selectStudents) {
          ForEach(note.shown.everyone) { student in
            Toggle(
              student.name,
              isOn: Binding {
                chosen.contains(student.id)
              } set: { _ in
                toggle(student.id)
              })
          }
        }
        .fixedSize()
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .frame(maxHeight: 88)
    .fixedSize(horizontal: false, vertical: true)
  }

  private func toggle(_ id: Door.StudentId) { note.change { $0.studentIds.toggle(id) } }
}

/// Something picked for the note. A press takes it off.
private struct NoteChip: View {
  let name: String
  let colour: NSColor?
  let remove: () -> Void

  var body: some View {
    Button(action: remove) {
      HStack(spacing: 6) {
        if let colour { Circle().fill(Color(nsColor: colour)).frame(width: 8, height: 8) }
        Text(name)
        Image(systemName: "xmark").imageScale(.small).foregroundStyle(Look.text2)
      }
      .font(.system(size: Look.textSm))
      .padding(.horizontal, Look.space2)
      .frame(height: 22)
      .background(Look.controlFill, in: .rect(cornerRadius: 6))
    }
    .buttonStyle(.plain)
    .help("\(Rules.ObservationsLabels.remove) \(name)")
    .accessibilityLabel("\(Rules.ObservationsLabels.remove) \(name)")
  }
}

extension Array where Element: Equatable {
  /// Takes it off, or puts it at the end.
  fileprivate mutating func toggle(_ one: Element) {
    if let at = firstIndex(of: one) { remove(at: at) } else { append(one) }
  }
}
#endif
