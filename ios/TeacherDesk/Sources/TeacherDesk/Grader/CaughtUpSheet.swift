import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// After the last student of a run through the Inbox: each piece with grades waiting, and returning them all at once. ← or
/// Escape goes back to that student (features/grader/web/CaughtUpBox.tsx).
struct CaughtUpSheet: View {
  let done: Rules.CaughtUp
  let grader: Grader

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(Labels.caughtUp).font(.system(size: Look.textXl, weight: .semibold)).accessibilityAddTraits(.isHeader)
      ForEach(done.pieces, id: \.self) { piece in
        HStack {
          Text(piece.title)
          Spacer(minLength: Look.space4)
          Text(piece.count).foregroundStyle(Look.text2)
        }
        .font(.system(size: Look.textBase))
      }
      HStack {
        Spacer()
        if let returns = done.returns {
          Button(Labels.notYet, action: finish)
          Button(returns, action: grader.returnRun)
            .buttonStyle(.borderedProminent).keyboardShortcut(.defaultAction)
        } else {
          Button(Labels.done, action: finish).buttonStyle(.borderedProminent).keyboardShortcut(.defaultAction)
        }
      }
    }
    .padding(Look.space5)
    .frame(width: 400)
    .focusable()
    .focusEffectDisabled()
    .onKeyPress(.leftArrow) {
      grader.caughtUp = nil
      return .handled
    }
    .onExitCommand { grader.caughtUp = nil }
    .modifier(AsksFirst(asked: Bindable(grader).asked))
  }

  private func finish() {
    grader.caughtUp = nil
    grader.close()
  }
}
