import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// A note on a page: its number on the pin, and its words under it (features/grader/web/pane/PageMarks.tsx).
struct NoteBox: View {
  /// How far in from the box's side the middle of its pin is.
  static let pin: CGFloat = 32
  static let width: CGFloat = 240

  let note: Rules.DrawnNote
  let page: Door.PageId
  let look: WorkLook

  var body: some View {
    let colour = Look.colour(look.marks?.noteColour ?? "")
    VStack(alignment: note.isLeft ? .trailing : .leading, spacing: 0) {
      Text(String(Int(note.number)))
        .font(.system(size: Look.textXs, weight: .bold))
        .foregroundStyle(Look.onFill)
        .frame(width: 24, height: 24)
        .background(colour, in: .circle)
        .padding(.horizontal, Self.pin - 12)
      HStack(alignment: .center, spacing: Look.space2) {
        Text(note.text)
          .lineLimit(3)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
          .help(note.text)
        if look.isDown {
          Button(note.removes, systemImage: "xmark") { look.remove(note.id, on: page) }
            .labelStyle(.iconOnly)
            .buttonStyle(.borderless)
            .help(Labels.removeNote)
        }
      }
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .background(Look.surface, in: .rect(cornerRadius: 10))
      .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(colour, lineWidth: 2) }
    }
    .frame(width: Self.width)
  }
}

/// A note being written, at its pin. Return keeps it, and so does leaving it, by Escape too. Cancel drops it
/// (features/grader/web/pane/NewNoteBox.tsx).
struct NewNoteBox: View {
  let look: WorkLook
  let isLeft: Bool
  /// The keyboard goes back to the work.
  let leave: () -> Void
  @State private var text = ""
  @FocusState private var isIn: Bool

  private static let longest = 500

  var body: some View {
    VStack(alignment: isLeft ? .trailing : .leading, spacing: 0) {
      Circle().fill(Look.colour(look.marks?.noteColour ?? "")).frame(width: 24, height: 24)
        .padding(.horizontal, NoteBox.pin - 12)
        .accessibilityHidden(true)
      VStack(alignment: .trailing, spacing: Look.space2) {
        TextField(Labels.writeNote, text: typed, axis: .vertical)
          .textFieldStyle(.plain)
          .lineLimit(3...8)
          .focused($isIn)
          .onSubmit(save)
          .onExitCommand(perform: keepAndLeave)
          .onChange(of: text) { was, now in text = now.fitted(in: Self.longest, over: was) }
          .accessibilityLabel(Labels.noteTool)
          .padding(Look.space2)
          .background(Look.controlFill, in: .rect(cornerRadius: Look.radiusSm))
        HStack {
          Button(Labels.cancel, action: drop)
          Button(Labels.saveNote, action: save).buttonStyle(.borderedProminent)
        }
      }
      .font(.system(size: Look.textBase))
      .foregroundStyle(Look.text)
      .padding(Look.space2)
      .background(Look.surface, in: .rect(cornerRadius: 10))
      .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Look.dividerStrong) }
    }
    .frame(width: NoteBox.width)
    .onAppear { DispatchQueue.main.async { isIn = true } }
  }

  /// The look has each letter as it is typed, to keep if the box goes.
  private var typed: Binding<String> {
    Binding {
      text
    } set: {
      look.noteText = $0.fitted(in: Self.longest, over: text)
      text = $0
    }
  }

  private func save() {
    if look.saveNote() { leave() } else { isIn = true }
  }

  private func keepAndLeave() {
    leave()
    look.leaveNote()
  }

  private func drop() {
    leave()
    look.dropNote()
  }
}

/// A page's own Rotate, in Side by Side.
struct TurnButton: View {
  let press: () -> Void

  var body: some View {
    Button(Labels.rotate, systemImage: "rotate.right", action: press)
      .labelStyle(.iconOnly)
      .help(Labels.rotate)
      .fixedSize()
  }
}
