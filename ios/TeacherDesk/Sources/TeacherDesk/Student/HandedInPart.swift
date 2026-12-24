import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// A page of work as a small picture, as wide as it is given and cut at its foot.
struct PageThumb: View {
  let page: StudentPictures.Page
  let name: String
  let pictures: StudentPictures

  var body: some View {
    ZStack(alignment: .top) {
      Look.surface2
      switch pictures.picture(page) {
      case .here(let image):
        Color.clear.overlay(alignment: .top) { Image(nsImage: image).resizable().scaledToFill() }.clipped()
      case .failed:
        Text(Labels.pictureFailed)
          .font(.system(size: Look.textXs))
          .foregroundStyle(Look.text2)
          .padding(Look.space2)
      case .opening: Color.clear
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(name)
    .accessibilityAddTraits(.isImage)
    .onAppear { pictures.show(page) }
    .onDisappear { pictures.hide(page) }
  }
}

/// The first lines of what was typed, on a small sheet.
struct WritingThumb: View {
  let lines: [String]
  let name: String

  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      ForEach(lines.indices, id: \.self) { at in
        Text(lines[at]).fontWeight(at == 0 ? .bold : .regular).lineLimit(1)
      }
    }
    .font(.system(size: 11))
    .foregroundStyle(Look.text)
    .padding(12)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(Look.surface)
    .clipped()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(name)
    .accessibilityAddTraits(.isImage)
  }
}

/// What the student handed in on a piece: its pages as small pictures, each of which opens the Grader, and what was typed
/// or linked (features/student/web/HandedIn.tsx).
struct HandedInPart: View {
  let work: Door.HandedInWork
  let id: Door.AssessmentId
  let title: String
  let model: StudentModel
  let studentId: Door.StudentId
  let grade: (Door.AssessmentId) -> Void

  private static let width: CGFloat = 184

  var body: some View {
    let count = work.pages.count + (work.writing.isEmpty ? 0 : 1)
    let wide = count == 1 ? Self.width : (Self.width - 6) / 2
    VStack(alignment: .leading, spacing: 6) {
      if count == 0, work.links.isEmpty {
        Text(Labels.handedInOnPaper).font(.system(size: Look.textBase))
      }
      if count > 0 {
        LazyVGrid(columns: Array(repeating: GridItem(.fixed(wide), spacing: 6), count: min(count, 2)), spacing: 6) {
          if !work.writing.isEmpty {
            press(wide, Labels.writing) { WritingThumb(lines: work.writing, name: Labels.writing) }
          }
          ForEach(work.pages.indices, id: \.self) { at in
            let which = "Page \(at + 1) of \(work.pages.count)"
            press(wide, "\(which), open in the grader") {
              PageThumb(page: page(work.pages[at]), name: "\(which) of \(title)", pictures: model.pictures)
            }
          }
        }
        .frame(width: Self.width)
      }
      ForEach(work.links, id: \.url) { link in
        if let url = URL(string: link.url) {
          Link(link.title, destination: url).foregroundStyle(Look.link).multilineTextAlignment(.leading)
        }
      }
    }
    .frame(width: Self.width, alignment: .leading)
  }

  private func page(_ page: Door.HandedInPage) -> StudentPictures.Page {
    let cell = Door.Cell(classId: model.classId, studentId: studentId, assessmentId: id)
    return StudentPictures.Page(cell: cell, id: page.id, size: page.hasThumb ? .thumb : .page)
  }

  private func press(_ wide: CGFloat, _ name: String, @ViewBuilder _ picture: () -> some View) -> some View {
    Button {
      grade(id)
    } label: {
      picture().frame(width: wide, height: wide * 4 / 3).boxed().contentShape(.rect)
    }
    .buttonStyle(.plain)
    .pointerStyle(.zoomIn)
    .accessibilityLabel(name)
  }
}

/// What the teacher gave and wrote on a piece: the comment first, then each criterion (features/student/web/Feedback.tsx).
struct FeedbackPart: View {
  let feedback: Door.PieceFeedback
  var size = Look.textMd

  var body: some View {
    let hasWords = feedback.rows.contains { !$0.comment.isEmpty || !$0.beyond.isEmpty }
    if !feedback.comment.isEmpty {
      Text(feedback.comment)
        .font(.system(size: size))
        .lineSpacing(4)
        .textSelection(.enabled)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.leading, Look.space3)
        .overlay(alignment: .leading) { Look.border2.frame(width: 3) }
    }
    if !feedback.rows.isEmpty {
      VStack(spacing: 0) {
        ForEach(feedback.rows.indices, id: \.self) { at in
          if at > 0 { Look.border.frame(height: 1) }
          row(feedback.rows[at], hasWords).padding(.horizontal, 14).padding(.vertical, 10)
        }
      }
      .boxed(Look.radiusSm)
    }
  }

  private func row(_ row: Door.FeedbackRow, _ hasWords: Bool) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: Look.space4) {
      Text(row.name)
        .font(.system(size: size, weight: .semibold))
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: hasWords ? 220 : .infinity, alignment: .leading)
      LevelPill(row.score, row.level).frame(width: hasWords ? 150 : nil, alignment: .leading)
      if hasWords { words(row).frame(maxWidth: .infinity, alignment: .leading) }
    }
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private func words(_ row: Door.FeedbackRow) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      if feedback.isSinglePoint {
        if !row.beyond.isEmpty { note(Labels.wentBeyond, row.beyond) }
        if !row.comment.isEmpty { note(Labels.workOn, row.comment) }
      } else {
        Text(row.comment)
      }
    }
    .font(.system(size: size))
    .lineSpacing(3)
    .fixedSize(horizontal: false, vertical: true)
  }

  private func note(_ label: String, _ words: String) -> Text {
    Text("\(Text(label).font(.system(size: Look.textSm, weight: .bold))) \(words)")
  }
}
