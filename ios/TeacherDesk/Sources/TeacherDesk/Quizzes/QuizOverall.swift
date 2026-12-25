import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// The one comment on the whole piece: the Grader's own, so either page shows what the other saved
/// (web/OverallComment.tsx). It saves at a rest, and when it is left.
struct QuizOverall: View {
  let student: Rules.StudentShown
  let model: QuizModel
  let at: FocusState<QuizBox?>.Binding

  /// As in the Grader.
  private static let rest = Duration.milliseconds(800)

  var body: some View {
    let box = QuizBox.comment(student.id)
    let now = model.boxes.text(in: box, saved: student.comment)
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(Labels.overallComment).fontWeight(.semibold).accessibilityHidden(true)
      TextField(
        Labels.overallComment, text: model.boxes.binding(to: box, saved: student.comment),
        prompt: Text(student.commentHint), axis: .vertical
      )
      .labelsHidden()
      .lineLimit(2...8)
      .textFieldStyle(.roundedBorder)
      .focused(at, equals: box)
      .onChange(of: at.wrappedValue) { was, _ in if was == box { model.boxes.leave(box) } }
      .task(id: now) {
        try? await Task.sleep(for: Self.rest)
        if !Task.isCancelled { model.boxes.leave(box) }
      }
      .onDisappear { model.boxes.leave(box) }
    }
  }
}
