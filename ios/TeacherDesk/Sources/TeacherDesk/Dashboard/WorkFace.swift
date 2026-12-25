import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The face of one piece of work: its first page, or what stands in for one (features/dashboard/web/Sheet.tsx).
struct WorkFace: View {
  let assessmentId: Door.AssessmentId
  let sheet: Rules.WorkSheet
  /// Whose work it is, for work with no picture.
  let name: String
  var isQuiz = false
  /// In view: only then is its picture asked for.
  var isSeen = true
  let pictures: WorkPictures

  var body: some View {
    if isQuiz {
      QuizFace()
    } else {
      switch sheet.kind {
      case .page: page
      case .paper: paper
      case .recording: RecordingFace()
      case .none: LinedFace()
      }
    }
  }

  @ViewBuilder private var page: some View {
    let of = sheet.pageId.map { WorkPictures.Sheet(assessment: assessmentId, student: sheet.studentId, page: $0) }
    Color.clear
      .overlay(alignment: .top) {
        if let image = of.flatMap(pictures.image) { Image(nsImage: image).resizable().scaledToFill() }
      }
      .clipped()
      .onAppear { if let of, isSeen { pictures.show(of) } }
      .onDisappear { if let of { pictures.hide(of) } }
      // Another page can come to the top of the stack.
      .onChange(of: of) { old, new in
        if let old { pictures.hide(old) }
        if let new, isSeen { pictures.show(new) }
      }
      .onChange(of: isSeen) { _, now in
        guard let of else { return }
        if now { pictures.show(of) } else { pictures.hide(of) }
      }
  }

  private var paper: some View {
    VStack(spacing: Look.space1) {
      Text(name).fontWeight(.semibold).foregroundStyle(Look.text)
      Text(Labels.onPaper)
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
    .multilineTextAlignment(.center)
    .padding(Look.space3)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

/// A lined sheet, for work with nothing to picture.
private struct LinedFace: View {
  var body: some View {
    Canvas { sheet, size in
      for line in stride(from: 17.5, to: size.height, by: 18) {
        sheet.fill(Path(CGRect(x: 0, y: line, width: size.width, height: 1)), with: .color(Look.dividerHeavy))
      }
    }
  }
}

private struct RecordingFace: View {
  private static let heights: [CGFloat] = [
    30, 55, 80, 45, 95, 60, 35, 70, 100, 50, 75, 40, 85, 60, 30, 65, 45, 25,
  ]

  var body: some View {
    VStack(spacing: Look.space3) {
      Image(systemName: "play.fill")
        .font(.system(size: 14))
        .foregroundStyle(Look.message)
        .frame(width: 34, height: 34)
        .background(Look.onFill, in: .circle)
      HStack(spacing: 2) {
        ForEach(Array(Self.heights.enumerated()), id: \.offset) { bar in
          Capsule().fill(Look.linkInverse).frame(width: 2, height: 26 * bar.element / 100)
        }
      }
      .frame(height: 26)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Look.message)
  }
}

/// Marks drawn on a sheet: two right, one wrong, one still to assess.
private struct QuizFace: View {
  private struct Mark {
    let symbol: String
    let ink: Color
    let width: CGFloat
  }

  private static let marks = [
    Mark(symbol: "checkmark", ink: Look.score3Text, width: 0.78),
    Mark(symbol: "checkmark", ink: Look.score3Text, width: 0.56),
    Mark(symbol: "xmark", ink: Look.score1Text, width: 0.7),
    Mark(symbol: "questionmark", ink: Look.text2, width: 0.62),
  ]

  var body: some View {
    VStack(spacing: Look.space2) {
      ForEach(Self.marks, id: \.width) { mark in
        HStack(spacing: Look.space2) {
          Image(systemName: mark.symbol).font(.system(size: 11, weight: .bold)).foregroundStyle(mark.ink)
            .frame(width: 14, height: 14)
          GeometryReader { room in
            Capsule().fill(Look.surface2).frame(width: room.size.width * mark.width, height: 5)
              .frame(maxHeight: .infinity)
          }
          .frame(height: 14)
        }
      }
    }
    .padding(.horizontal, Look.space3)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}
