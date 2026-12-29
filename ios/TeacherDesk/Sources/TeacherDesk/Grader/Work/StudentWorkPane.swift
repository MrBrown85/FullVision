import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// What the student handed in, under a tool bar for how it is shown (features/grader/web/pane/StudentWork.tsx).
struct StudentWorkPane: View {
  let grader: Grader
  /// How much of its right the rubric is over.
  let covered: Double
  @State private var barHeight = 0.0

  private var shown: Rules.GraderShown { grader.shown }
  private var look: WorkLook { grader.work.look }
  /// The room for the bar over the pages: none where there is no bar.
  private var under: Double { shown.work != nil && look.count > 0 ? barHeight : 0 }

  var body: some View {
    WorkPages(grader: grader, shown: shown, pictures: grader.work.pictures, marks: look.marks)
      .onGeometryChange(for: CGSize.self) {
        $0.size
      } action: {
        look.measure(pane: $0, barHeight: under, covered: covered)
      }
      .onChange(of: [under, covered]) { look.measure(barHeight: under, covered: covered) }
      .overlay(alignment: .topLeading) {
        if let side = shown.work, look.count > 0 {
          WorkBar(side: side, grader: grader)
            .frame(maxWidth: .infinity)
            .padding(.trailing, covered)
            .onGeometryChange(for: Double.self) {
              // Mark Up's tools come down over the pages, and nothing on them moves.
              look.isDown ? barHeight : $0.size.height
            } action: {
              barHeight = $0
            }
        }
      }
      .background(Look.bgSecondary)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Labels.studentWork)
  }
}

/// The pages, in the Mac's own scroll view.
private struct WorkPages: NSViewRepresentable {
  let grader: Grader
  let shown: Rules.GraderShown
  let pictures: [StudentWork.Page: StudentWork.Picture]
  let marks: Rules.MarksShown?

  func makeNSView(context: Context) -> WorkScroll {
    WorkScroll(grader.work.look, WorkDocument(grader.work))
  }

  func updateNSView(_ pane: WorkScroll, context: Context) {
    let isNext = context.coordinator.cell != nil
    let isAnother = context.coordinator.cell != shown.workCell || context.coordinator.isFirst != shown.work?.isFirst
    (context.coordinator.cell, context.coordinator.isFirst) = (shown.workCell, shown.work?.isFirst)
    if isAnother { pane.beginAgain() }
    pane.sheets.show(shown, grader, isAnother: isAnother)
    // The first comes with the Grader's card.
    if isAnother, isNext { pane.fadeIn() }
  }

  func makeCoordinator() -> Last { Last() }

  /// Whose work was last on it.
  @MainActor final class Last {
    var cell: Door.Cell?
    var isFirst: Bool?
  }
}

/// A line about the work, with Try Again where that may help.
struct WorkSaid: View {
  let words: String
  let again: (() -> Void)?

  var body: some View {
    HStack(spacing: Look.space3) {
      Text(words).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
      if let again { Button(Labels.tryAgain, action: again) }
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space4)
    .frame(maxWidth: 640)
    .modifier(Paper())
    .spoken(words)
  }
}

/// What came in, whose whole line shows under the pointer, how late, and anyone with the same photo. Where the work has no
/// half of the page, a press opens it.
struct WorkChips: View {
  let says: Rules.GraderWorkSide
  let grader: Grader
  @State private var isTelling = false

  private var work: StudentWork { grader.work }

  var body: some View {
    // Whole or not at all: the name comes first in a narrow window.
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space2) {
        chip
        late
        ForEach(says.samePhotos, id: \.studentId) { same in
          Button {
            grader.go(to: same.studentId)
          } label: {
            BarChip(words: same.words, ink: Look.noticeText, fill: Look.noticeBg)
          }
          .buttonStyle(.bare)
          .help(same.tip)
        }
      }
      HStack(spacing: Look.space2) {
        chip
        late
      }
      chip
      Color.clear.frame(width: 0, height: 0)
    }
  }

  @ViewBuilder private var late: some View {
    if !says.late.isEmpty { BarChip(words: says.late, ink: Look.score2Text, fill: Look.score2Bg) }
  }

  @ViewBuilder private var chip: some View {
    if let chip = says.chip {
      if !work.isBeside, says.isIn {
        Button(action: work.open) { BarChip(words: chip.words) }
          .buttonStyle(.bare)
          .help(chip.line)
          .accessibilityLabel(chip.line)
      } else {
        Button {
          isTelling = true
        } label: {
          BarChip(words: chip.words)
        }
        .buttonStyle(.bare)
        .help(chip.line)
        .accessibilityLabel(chip.line)
        .popover(isPresented: $isTelling, arrowEdge: .bottom) { Text(chip.line).padding(Look.space3) }
      }
    }
  }
}
