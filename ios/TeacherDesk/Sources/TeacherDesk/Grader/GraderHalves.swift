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
  @Environment(\.graderPart) private var part

  /// The rubric over the work stands off the page's edge.
  private static var offEdge: CGFloat { Look.space2 }

  private var edge: WorkEdge { grader.work.edge }

  var body: some View {
    Group {
      if !grader.work.isBeside {
        grading
      } else if total <= WorkEdge.stacked {
        VStack(spacing: 0) {
          work(covered: 0).frame(maxHeight: .infinity)
          Look.dividerStrong.frame(height: 1)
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
      if part != .whole {
        Color.clear
      } else if grader.shown.work?.recording == nil {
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
        .background(Look.bg)
        .clipShape(.rect(cornerRadius: isOver ? Look.radiusXl : 0))
        .overlay {
          if isOver { RoundedRectangle(cornerRadius: Look.radiusXl).stroke(Look.dividerStrong) }
        }
        .overlay(alignment: .leading) { if !isOver { Look.dividerStrong.frame(width: 1) } }
        .background { RoundedRectangle(cornerRadius: Look.radiusXl).fill(Look.bg).shaded(isOver ? Look.shadowLg : []) }
        .overlay(alignment: .leading) { EdgeHandle(edge: edge, focus: focus).offset(x: -EdgeHandle.width / 2) }
        .padding(isOver ? Self.offEdge : 0)
    }
  }
}
