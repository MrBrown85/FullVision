import SwiftUI
import TeacherKit

/// The comments on a criterion or a competency, and a line for one student of the group, to read.
struct RowComments: View {
  let card: Rules.GraderCard
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  var body: some View {
    if card.isCommentClosed, !grader.isCommenting(card) {
      let words = grader.text(in: .row(card.rowId, .comment))
      if !words.isEmpty {
        Button {
          grader.comment(on: card)
        } label: {
          Text(words).modifier(Quoted(edge: Look.link)).contentShape(.rect)
        }
        .buttonStyle(OnLockedCard())
      }
    } else if !card.comments.isEmpty {
      // Work On at the left and Went Beyond at the right, as on paper. Beside a student's work, one under the other.
      let across = AnyLayout(HStackLayout(alignment: .top, spacing: Look.space3))
      let down = AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space3))
      (grader.work.isBeside ? down : across) { ForEach(card.comments, id: \.which) { box($0) } }
    }
    if let own = card.ownLine {
      Text("\(Text(own.label).bold()) \(own.text)").modifier(Quoted(edge: Look.dividerStrong))
    }
  }

  private func box(_ comment: Rules.CardComment) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      if !card.isCommentClosed {
        Text(comment.label).font(.system(size: Look.textSm, weight: .semibold)).accessibilityHidden(true)
      }
      let box = Grader.Box.row(card.rowId, comment.which)
      CommentBox(grader: grader, focus: focus, box: box, placeholder: comment.placeholder, spoken: comment.spoken)
        .modifier(
          UnderLastTime(
            rules: grader.rules, cell: card.isCommentClosed ? grader.shown.cell : nil, rowId: card.rowId))
      // A criterion's own comment has its offers too.
      if card.isCommentClosed, !grader.shown.isLocked { CommentOffers(box: OfferedBox(grader, box, card.rowId)) }
    }
  }
}

/// Words said before, beside a line.
private struct Quoted: ViewModifier {
  let edge: Color

  func body(content: Content) -> some View {
    content
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text2)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.leading, Look.space3)
      .overlay(alignment: .leading) { edge.frame(width: 3) }
      .padding(.vertical, 2)
      .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A comment to type. It grows to three lines, and then scrolls.
struct CommentBox: View {
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding
  let box: Grader.Box
  let placeholder: String
  let spoken: String
  var lines = 1...3
  var least: CGFloat = 0

  var body: some View {
    let isGrey = focus.wrappedValue == .box(box) && !grader.grey.isEmpty
    TextField(isGrey ? grader.grey : placeholder, text: grader.binding(to: box), axis: .vertical)
      .textFieldStyle(.plain)
      .lineLimit(lines)
      .focused(focus, equals: .box(box))
      .accessibilityLabel(spoken)
      .modifier(InCommentBox(isIn: focus.wrappedValue == .box(box), least: least) { grader.pressedBeside(box) })
      .keptClear(grader.focus == .box(box))
      .onAppear { DispatchQueue.main.async { grader.hasOpened(box) } }
  }
}

/// A box to type in: white, with a grey edge, and a blue one with a pale ring while it has the keyboard
/// (ui/TextBox.module.css).
struct TypedIn: ViewModifier {
  let isIn: Bool
  let radius: CGFloat
  /// A press beside the words, which AppKit's own field doesn't reach to.
  var pressed: (() -> Void)?

  func body(content: Content) -> some View {
    content
      .background {
        RoundedRectangle(cornerRadius: radius).fill(Look.surface)
          .contentShape(.rect).onTapGesture { pressed?() }
      }
      .overlay { RoundedRectangle(cornerRadius: radius).strokeBorder(isIn ? Look.active : Look.border) }
      .background {
        if isIn { RoundedRectangle(cornerRadius: radius + 3).fill(Look.active.opacity(0.15)).padding(-3) }
      }
  }
}

/// The box around it.
struct InCommentBox: ViewModifier {
  /// It has the keyboard.
  var isIn = false
  /// The least it is high.
  var least: CGFloat = 0
  var pressed: (() -> Void)?

  func body(content: Content) -> some View {
    content
      .font(.system(size: Look.textBase))
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .frame(minHeight: max(least, 36), alignment: least > 0 ? .top : .center)
      .modifier(TypedIn(isIn: isIn, radius: 10, pressed: pressed))
  }
}
