import SwiftUI
import TeacherKit

/// The two halves of the page: the work, where there is any, and the grading beside it or floating over it, with the edge
/// between them (features/grader/web/Grader.tsx, `useHalves`).
struct GraderHalves<Grading: View>: View {
  let grader: Grader
  /// How wide the Grader is.
  let total: CGFloat
  let focus: FocusState<Grader.Focus?>.Binding
  @ViewBuilder let grading: Grading

  /// Narrower than this, the work is over the rubric and there is no edge between them.
  private static var stacked: CGFloat { 876 }
  /// The rubric over the work stands off the page's edge.
  private static var offEdge: CGFloat { 8 }

  private var edge: WorkEdge { grader.work.edge }

  var body: some View {
    Group {
      if !grader.work.isBeside {
        grading
      } else if total <= Self.stacked {
        VStack(spacing: 0) {
          work(covered: 0).frame(maxHeight: .infinity)
          Divider()
          grading.frame(maxHeight: .infinity)
        }
      } else {
        halves
      }
    }
    .onChange(of: total, initial: true) { edge.measure(total) }
  }

  @ViewBuilder private func work(covered: Double) -> some View {
    Group {
      if grader.shown.work?.recording == nil {
        StudentWorkPane(grader: grader, covered: covered)
      } else {
        RecordingPane(grader: grader, covered: covered)
      }
    }
    // Over the bottom of the work, it is over nothing being typed in or pressed.
    .overlay(alignment: .bottom) {
      if let told = grader.told {
        UndoMessage(words: told.words, undo: told.change.map { change in { grader.takeBack(change) } })
          .padding(.trailing, covered)
      }
    }
  }

  /// The work keeps its place in the page as the rubric goes over it, and comes beside it.
  private var halves: some View {
    let isOver = edge.isOver
    return ZStack(alignment: .trailing) {
      work(covered: isOver ? edge.width + Self.offEdge : 0)
        .padding(.trailing, isOver ? 0 : edge.width)
      grading
        .frame(width: edge.width)
        .background(Look.surface)
        .clipShape(.rect(cornerRadius: isOver ? Look.radius : 0))
        .overlay {
          if isOver { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.dividerStrong) }
        }
        .overlay(alignment: .leading) { if !isOver { Look.dividerStrong.frame(width: 1) } }
        .shadow(color: .black.opacity(isOver ? 0.18 : 0), radius: 16, y: 6)
        .overlay(alignment: .leading) { EdgeHandle(edge: edge, focus: focus).offset(x: -EdgeHandle.width / 2) }
        .padding(isOver ? Self.offEdge : 0)
    }
  }
}
