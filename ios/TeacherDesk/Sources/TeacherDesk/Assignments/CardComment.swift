import AppKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// A comment on a row, to type (web/grading/RowComment.tsx). Work On, Went Beyond and a line for one student each have
/// their name beside them.
struct CardComment: View {
  let comment: Rules.WorkComment
  let box: CardBox
  let hasLabel: Bool
  let model: AssignmentsModel
  let at: FocusState<CardFocus?>.Binding
  let keys: CardKeyboard
  /// Where Return goes from a comment with no name beside it.
  var next: () -> Void = {}

  var body: some View {
    let text = model.boxes.text(in: box, saved: comment.text)
    // Work On and Went Beyond have none, and a line for one student.
    let offered = hasLabel ? nil : model.offered(for: box, on: row, saved: comment.text, at)
    VStack(alignment: .trailing, spacing: Look.space1) {
      if let offered, let row { LastTimeLine(rules: model.rules, cell: offered.cell, rowId: row) }
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        if hasLabel { Text(comment.label).fontWeight(.semibold).frame(width: 90, alignment: .leading) }
        TextField(
          comment.spoken,
          text: Binding {
            model.boxes.text(in: box, saved: comment.text)
          } set: {
            model.boxes.type(taken($0), in: box, saved: comment.text)
          }, prompt: Text(model.offers.grey(in: box) ?? comment.placeholder), axis: .vertical
        )
        .lineLimit(1...6)
        .textFieldStyle(.house)
        .modifier(TakesKeyboard(place: .box(box), at: at, keys: keys))
        .accessibilityLabel(comment.spoken)
        .modifier(TakesOffers(box: box, offered: offered, model: model))
        .onSubmit {
          if hasLabel { at.wrappedValue = nil } else if !model.takeGrey(offered) { next() }
        }
      }
      if let offered { CommentOffers(box: offered) }
      if comment.isPrinted, at.wrappedValue == .box(box) { PrintedCount(text: text, longest: Int(comment.longest)) }
    }
  }

  private var row: Door.RowId? { if case .row(let row, _) = box.what { row } else { nil } }

  /// What it takes of what is typed, which is then all it shows.
  private func taken(_ typed: String) -> String {
    let words = typed.fitted(in: Int(comment.longest), over: model.boxes.text(in: box, saved: comment.text))
    if words != typed, let view = NSApp.keyWindow?.firstResponder as? NSTextView, let field = view.delegate {
      DispatchQueue.main.async { [weak view] in
        // Another box has the same editor once it has the keyboard.
        if view?.delegate === field { view?.keepOnly(words) }
      }
    }
    return words
  }
}

/// "38 / 500". Amber once it is longer than a quarter sheet has room for.
private struct PrintedCount: View {
  let text: String
  let longest: Int
  /// About two printed lines on a quarter sheet, which cuts off what is under them.
  private static let quarter = 140

  var body: some View {
    let count = text.trimmingCharacters(in: .whitespacesAndNewlines).utf16.count
    Text("\(count) / \(longest)")
      .monospacedDigit()
      .font(.system(size: Look.textXs))
      .foregroundStyle(count > Self.quarter ? Look.score2Text : Look.text2)
      .help(
        "Prints under this criterion on the rubric handout. About \(Self.quarter) characters fit in two lines on a quarter sheet."
      )
  }
}

/// The lines for one student alone, under a group's comment. With the comment open each is a box, and there is a button for
/// everyone in the group without one (web/grading/Alone.tsx).
struct AloneLines: View {
  let line: Rules.CardLine
  let rowId: Door.RowId
  let id: Door.AssessmentId
  let model: AssignmentsModel
  let at: FocusState<CardFocus?>.Binding
  let keys: CardKeyboard
  let isOpen: Bool
  /// Given a box on this opening. The next time, only those with words have one.
  @State private var added: Set<Door.StudentId> = []

  var body: some View {
    let shown = line.alone.filter { !$0.comment.text.isEmpty || added.contains($0.studentId) }
    let others = line.alone.filter { $0.comment.text.isEmpty && !added.contains($0.studentId) }
    VStack(alignment: .leading, spacing: Look.space2) {
      ForEach(shown, id: \.studentId) { one in
        if isOpen {
          CardComment(comment: one.comment, box: box(one), hasLabel: true, model: model, at: at, keys: keys)
        } else if !one.comment.text.isEmpty {
          Text("\(Text(one.first).bold().foregroundStyle(Look.text)) \(one.comment.text)").foregroundStyle(Look.text2)
        }
      }
      if isOpen, !others.isEmpty {
        Wrapping(across: Look.space2, down: Look.space1) {
          Text(Labels.lineForOne).foregroundStyle(Look.text2)
          ForEach(others, id: \.studentId) { one in
            Button(one.called) {
              added.insert(one.studentId)
              Task { at.wrappedValue = .box(box(one)) }  // once its box is there
            }
            .buttonStyle(.bare)
            .fontWeight(.semibold)
            .foregroundStyle(Look.link)
            .help(one.tip)
            .accessibilityHint(one.tip)
          }
        }
      }
    }
    .padding(.leading, Look.space5)
    .onChange(of: isOpen) { if !isOpen { added = [] } }
  }

  private func box(_ one: Rules.AloneWords) -> CardBox {
    CardBox(cell: model.cell(id, one.studentId), what: .row(rowId, one.comment.which))
  }
}
