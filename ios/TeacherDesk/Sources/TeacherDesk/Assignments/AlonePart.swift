import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// The lines for one student alone. With the comment open each is a box, and there is a button for everyone in the group
/// without one (web/grading/Alone.tsx).
struct AlonePart: View {
  let line: Rules.CardLine
  let rowId: Door.RowId
  let id: Door.AssessmentId
  let isNoting: Bool
  let model: AssignmentsModel
  let at: FocusState<CardFocus?>.Binding
  /// The row, where the keyboard goes back to.
  let back: CardFocus
  /// Whose line has been asked for, and has no words yet.
  @State private var added: [Door.StudentId] = []

  var body: some View {
    let shown = line.alone.filter { !$0.text.isEmpty || (isNoting && added.contains($0.studentId)) }
    let others = isNoting ? line.alone.filter { one in !shown.contains { $0.studentId == one.studentId } } : []
    ForEach(shown, id: \.studentId) { one in
      if isNoting { box(one) } else { Text("\(Text(one.first).bold()) \(one.text)") }
    }
    if !others.isEmpty {
      Wrapping(across: Look.space2, down: Look.space1) {
        Text(Labels.lineForOne).foregroundStyle(Look.text2)
        ForEach(others, id: \.studentId) { one in
          Button(one.called) {
            added.append(one.studentId)
            at.wrappedValue = .box(boxOf(one))
          }
          .help(one.tip)
          .accessibilityLabel(one.tip)
        }
      }
      .controlSize(.small)
    }
  }

  private func boxOf(_ one: Rules.AloneWords) -> CardBox {
    CardBox(cell: model.cell(id, one.studentId), what: .row(rowId, one.which))
  }

  private func box(_ one: Rules.AloneWords) -> some View {
    let box = boxOf(one)
    return HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
      Text(one.first).fontWeight(.semibold)
      TextField(
        one.spoken,
        text: Binding {
          model.boxes.text(in: box, saved: one.text)
        } set: {
          model.boxes.type($0, in: box, saved: one.text)
        }, prompt: Text(one.placeholder), axis: .vertical
      )
      .lineLimit(1...6)
      .textFieldStyle(.roundedBorder)
      .focused(at, equals: .box(box))
      .onSubmit { at.wrappedValue = back }
      .onExitCommand { at.wrappedValue = back }
    }
  }
}
