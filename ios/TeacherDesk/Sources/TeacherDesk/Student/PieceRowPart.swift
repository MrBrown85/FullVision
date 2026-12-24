import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// One piece of work as a row that opens in place (features/student/web/PieceRow.tsx).
struct PieceRowPart: View {
  let piece: Rules.PieceRow
  /// What is in it once it is open, and here.
  let inside: Rules.InsidePiece?
  let model: StudentModel
  let studentId: Door.StudentId
  @State private var isOver = false

  var body: some View {
    let isOpen = model.visit.openPiece == piece.id
    VStack(spacing: 0) {
      Button {
        model.visit.openPiece = isOpen ? nil : piece.id
      } label: {
        row(isOpen).background(isOver ? Look.overlayHover : .clear).contentShape(.rect)
      }
      .buttonStyle(.plain)
      .onHover { isOver = $0 }
      .accessibilityLabel(said)
      .accessibilityValue(isOpen ? "expanded" : "collapsed")
      if isOpen, let inside { PieceInside(piece: piece, inside: inside, model: model, studentId: studentId) }
    }
    .background(isOpen ? Look.bg : .clear)
  }

  private var said: String {
    [piece.title, piece.status?.words ?? "", piece.day, piece.score.main, piece.score.under].filter { !$0.isEmpty }
      .joined(separator: ", ")
  }

  private func row(_ isOpen: Bool) -> some View {
    HStack(spacing: Look.space4) {
      VStack(alignment: .leading, spacing: 2) {
        HStack(spacing: Look.space2) {
          Text(piece.title)
            .font(.system(size: Look.textMd, weight: .semibold))
            .multilineTextAlignment(.leading)
            .fixedSize(horizontal: false, vertical: true)
          PieceStatusPill(status: piece.status)
        }
        Text(piece.day).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      Spacer(minLength: 0)
      PieceScoreShown(score: piece.score)
      Image(systemName: "chevron.right")
        .imageScale(.small)
        .foregroundStyle(Look.text3)
        .rotationEffect(.degrees(isOpen ? 90 : 0))
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
  }
}

private struct PieceInside: View {
  let piece: Rules.PieceRow
  let inside: Rules.InsidePiece
  let model: StudentModel
  let studentId: Door.StudentId
  @Environment(\.isNarrowPage) private var isNarrow

  var body: some View {
    let parts =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space4))
      : AnyLayout(HStackLayout(alignment: .top, spacing: Look.space6))
    VStack(alignment: .leading, spacing: Look.space4) {
      parts {
        VStack(alignment: .leading, spacing: Look.space3) { read }.frame(maxWidth: .infinity, alignment: .leading)
        if let work = inside.handedIn {
          HandedInPart(
            work: work, id: piece.id, title: piece.title, model: model, studentId: studentId, grade: model.grade)
        }
        FactsBox(names: piece.facts.map(\.name), width: 96) { Text(piece.facts[$0].text).bold() }
          .frame(maxWidth: isNarrow ? .infinity : 360)
      }
      VStack(alignment: .leading, spacing: Look.space3) {
        Line().stroke(Look.border, style: StrokeStyle(lineWidth: 1, dash: [4])).frame(height: 1)
        HStack(spacing: Look.space4) {
          Label(Labels.onlyYou, systemImage: "lock").foregroundStyle(Look.text2)
          TextLink(
            piece.status == .missing ? Labels.enterScoreInAssignments : Labels.openInAssignments,
            model.assessmentPage(piece.id))
        }
        .font(.system(size: Look.textSm, weight: .semibold))
      }
    }
    .padding(.horizontal, Look.space4)
    .padding(.top, Look.space1)
    .padding(.bottom, Look.space4)
  }

  @ViewBuilder private var read: some View {
    let feedback = inside.feedback
    FeedbackPart(feedback: feedback)
    if !piece.task.isEmpty {
      VStack(alignment: .leading, spacing: 2) {
        PartTitle(Labels.theTask, size: Look.textSm, level: .h4).foregroundStyle(Look.text2)
        Text(piece.task).fixedSize(horizontal: false, vertical: true)
      }
    }
    if piece.status == .excused { Text(Labels.excusedWhy).fixedSize(horizontal: false, vertical: true) }
    if piece.task.isEmpty, piece.status != .excused, feedback.comment.isEmpty, feedback.rows.isEmpty {
      Text(Labels.nothingToRead).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
    }
  }
}

private struct Line: Shape {
  func path(in rect: CGRect) -> Path {
    Path {
      $0.move(to: CGPoint(x: rect.minX, y: rect.midY))
      $0.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
    }
  }
}

/// One rubric over the year: a row for each criterion, a column for each assessment
/// (features/student/web/RubricTable.tsx).
struct RubricTablePart: View {
  let table: Rules.RubricTable

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      PartTitle(table.name, size: Look.textLg, level: .h3)
        .padding(.horizontal, Look.space4)
        .padding(.vertical, Look.space3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Look.bg)
      Look.border.frame(height: 1)
      // As wide as the page where it fits. A longer one scrolls sideways.
      ViewThatFits(in: .horizontal) {
        grid.frame(maxWidth: .infinity)
        ScrollView(.horizontal) { grid }
      }
    }
    .boxed()
  }

  private var grid: some View {
    Grid(horizontalSpacing: Look.space4, verticalSpacing: 0) {
      GridRow(alignment: .bottom) {
        Text(Labels.criterion).gridColumnAlignment(.leading)
        ForEach(table.columns) { column in
          VStack(spacing: 0) {
            Text(column.title).lineLimit(1).frame(maxWidth: 140)
            Text(column.day).font(.system(size: Look.textXs, weight: .regular))
          }
          .help(column.title)
          .accessibilityElement(children: .combine)
        }
        Text(Labels.startToNow).fixedSize()
        Text(Labels.average)
      }
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.text2)
      .padding(.vertical, Look.space2)
      ForEach(table.rows.indices, id: \.self) { at in
        Look.dividerSubtle.frame(height: 1)
        row(table.rows[at]).padding(.vertical, Look.space2)
      }
    }
    .font(.system(size: Look.textBase))
    .padding(.horizontal, Look.space4)
  }

  private func row(_ row: Rules.CriterionLine) -> some View {
    GridRow {
      Text(row.name).fontWeight(.semibold).frame(minWidth: 150, maxWidth: 260, alignment: .leading)
      ForEach(row.cells) { cell in
        Text(cell.text)
          .bold()
          .foregroundStyle(cell.level == 0 ? Look.text3 : Look.markWords(cell.level))
          .padding(.horizontal, Look.space2)
          .padding(.vertical, Look.space1)
          .frame(minWidth: 34)
          .background(cell.level == 0 ? .clear : Look.markSoft(cell.level), in: .rect(cornerRadius: 7))
          .help(cell.tip)
          .accessibilityLabel(cell.tip)
      }
      if let moved = row.moved {
        Text("\(moved.from) → \(moved.to)")
          .fontWeight(.semibold)
          .foregroundStyle(moved.way == .down ? Look.noticeText : Look.text)
          .fixedSize()
          .accessibilityLabel("\(moved.from) \(Self.said(moved.way)) \(moved.to)")
      } else {
        Text("—")
      }
      Text(row.average).bold()
    }
  }

  private static func said(_ way: Rules.CriterionMoved.Way) -> String {
    switch way {
    case .up: "up to"
    case .down: "down to"
    case .steady: "still"
    }
  }
}
