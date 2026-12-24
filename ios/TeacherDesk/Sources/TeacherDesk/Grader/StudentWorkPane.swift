import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// What the student handed in, every page one under another at the width there is (features/grader/web/StudentWork.tsx).
struct StudentWorkPane: View {
  let shown: Rules.GraderShown
  let work: StudentWork

  var body: some View {
    ScrollView {
      VStack(spacing: Look.space3) {
        if let says = shown.work {
          if !says.said.isEmpty { said(says) }
          ForEach(says.writings) { StudentWriting(cell: shown.workCell, id: $0.id, by: $0.by) }
          ForEach(says.pages) { WorkPicture(cell: shown.workCell, page: $0, work: work) }
          if let note = says.note {
            VStack(alignment: .leading, spacing: Look.space1) {
              Text(note.title).font(.system(size: Look.textSm, weight: .semibold)).accessibilityAddTraits(.isHeader)
              Text(note.text).font(.system(size: Look.textBase)).textSelection(.enabled)
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: 640, alignment: .leading)
            .padding(Look.space4)
            .modifier(Paper())
          }
        } else if !shown.noWork.isEmpty {
          WorkSaid(words: shown.noWork, again: nil)
        }
      }
      .padding(Look.space6)
      .frame(maxWidth: .infinity)
    }
    // Made afresh for each student, so it opens at its top.
    .id(shown.workCell)
    .background(Look.bgSecondary)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.studentWork)
  }

  private func said(_ says: Rules.GraderWorkSide) -> WorkSaid {
    WorkSaid(words: says.said, again: says.offersAgain ? { work.tryAgain() } : nil)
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

/// One page: the small picture until the whole one is here, and a grey sheet until either is.
private struct WorkPicture: View {
  let cell: Door.Cell
  let page: Rules.ShownPage
  let work: StudentWork

  private func of(_ size: Door.PictureSize) -> StudentWork.Page {
    StudentWork.Page(cell: cell, id: page.id, size: size)
  }

  var body: some View {
    let (whole, small) = (work.picture(of(.page)), work.picture(of(.thumb)))
    ZStack {
      Look.surface2
      if case .here(let image) = whole {
        Image(nsImage: image).resizable().scaledToFit()
      } else if case .here(let image) = small {
        Image(nsImage: image).resizable().scaledToFit()
      }
      if case .failed = whole { WorkSaid(words: Labels.pageFailed) { work.ask(of(.page)) } }
    }
    .aspectRatio(page.shape, contentMode: .fit)
    .shadow(color: .black.opacity(0.12), radius: 6, y: 2)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(page.name)
    .onAppear {
      work.show(of(.page))
      if case .here = work.picture(of(.page)) { return }
      work.show(of(.thumb))
    }
    .onDisappear {
      work.hide(of(.page))
      work.hide(of(.thumb))
    }
  }
}

/// What came in, whose whole line shows under the pointer, and how late. Where the work has no half of the page, a press
/// opens it.
struct WorkChips: View {
  let says: Rules.GraderWorkSide
  let work: StudentWork

  var body: some View {
    // Whole or not at all: the name comes first in a narrow window.
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space2) {
        chip
        if !says.late.isEmpty { Chip(words: says.late, ink: Look.score2Text, fill: Look.score2Bg) }
      }
      chip
      Color.clear.frame(width: 0, height: 0)
    }
  }

  @ViewBuilder private var chip: some View {
    if let chip = says.chip {
      if !work.isBeside, says.isIn {
        Button(action: work.open) { Chip(words: chip.words) }
          .buttonStyle(.plain)
          .help(chip.line)
          .accessibilityLabel(chip.line)
      } else {
        Chip(words: chip.words).help(chip.line).accessibilityLabel(chip.line)
      }
    }
  }
}
