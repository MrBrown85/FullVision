import FullVisionKit
import StudentAPI
import SwiftUI

extension FeedbackView {
  /// See Your Work's line (s/page-work.ts): what the teacher marked, else how many pages are in; nil with neither.
  static func marksLine(_ marks: MarksCount) -> String? {
    guard let pages = marks.pages, pages > 0 else { return nil }
    let count = pages == 1 ? "1 page" : "\(pages) pages"
    guard let notes = marks.notes, notes > 0 else { return count + " with marks" }
    return count + " · " + (notes == 1 ? "1 note" : "\(notes) notes") + " on your work"
  }

  static func seeWorkLine(_ piece: Piece) -> String? {
    if let marks = piece.marks, let line = marksLine(marks) { return line }
    let pages = piece.work?.sent?.pages ?? 0
    return pages > 0 ? (pages == 1 ? "1 page" : "\(pages) pages") : nil
  }
}

struct FeedbackView: View {
  let piece: Piece
  @Environment(Session.self) private var session
  @State private var reflecting = false
  @State private var listening = false
  @State private var comparing = false
  @State private var seeing = false

  var body: some View {
    Screen {
      VStack(alignment: .leading, spacing: 2) {
        Text(piece.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
        if !piece.feedbackLine.isEmpty { Text(piece.feedbackLine).font(.subheadline).foregroundStyle(Color.ink2) }
      }
      if piece.revision?.state == "returned", piece.before != nil {
        BigButton("Before and After", systemImage: "rectangle.split.2x1") { comparing = true }
      }
      if !piece.result.feedbackOnly { ResultCard(piece: piece) }
      if !piece.result.comment.isEmpty { Said(text: piece.result.comment) }
      if let line = Self.seeWorkLine(piece) {
        Button {
          seeing = true
        } label: {
          Card {
            HStack(spacing: 12) {
              Image(systemName: "doc.richtext").font(.title2).foregroundStyle(Color.action)
              VStack(alignment: .leading, spacing: 2) {
                Text("See Your Work").fontWeight(.semibold).foregroundStyle(Color.ink)
                Text(line).font(.subheadline).foregroundStyle(Color.ink2)
              }
              Spacer()
              Chevron()
            }
          }
        }
        .buttonStyle(.plain)
      }
      if piece.takesSound, let summary = session.recordings?.summary(piece.id), (summary.parts ?? 0) > 0 {
        Button {
          listening = true
        } label: {
          Card {
            HStack(spacing: 12) {
              Image(systemName: "headphones").font(.title2).foregroundStyle(Color.action)
              VStack(alignment: .leading, spacing: 2) {
                Text("Listen to Your Work").fontWeight(.semibold).foregroundStyle(Color.ink)
                Text(
                  [
                    (summary.parts ?? 0) == 1 ? "1 Part" : "\(summary.parts ?? 0) Parts",
                    Recording.clock(summary.ms ?? 0),
                  ]
                  .joined(separator: " · ")
                )
                .font(.subheadline).foregroundStyle(Color.ink2)
              }
              Spacer()
              Chevron()
            }
          }
        }
        .buttonStyle(.plain)
      }
      if let page = session.page, page.canReflect(piece) {
        // Filled while there is something to do: a reflection to write, or the teacher's answer to read.
        let title = Reflecting.buttonTitle(page.piece(piece.id)?.reflection)
        BigButton(title, systemImage: "bubble.left.and.text.bubble.right", prominent: title != "Your Reflection") {
          reflecting = true
        }
      }
      if session.quizzes?.back[piece.id] != nil {
        BigButton("See Your Quiz", systemImage: "list.bullet.clipboard", prominent: true) {
          session.quizzes?.showBack(piece, line: piece.feedbackLine)
        }
      }
      if let rubric = piece.result.rubric, !rubric.rows.isEmpty {
        Text("Your Rubric").font(.title2.bold()).padding(.top, 4).accessibilityAddTraits(.isHeader)
        ForEach(rubric.rows, id: \.id) { row in
          if rubric.style == "single_point" {
            SinglePointCard(row: RubricRow(row), whose: piece.whose(row))
          } else {
            CriterionCard(row: RubricRow(row), whose: piece.whose(row))
          }
        }
      }
    }
    .navigationTitle("Your Feedback")
    .navigationBarTitleDisplayMode(.inline)
    .navigationDestination(isPresented: $reflecting) { ReflectFeedbackView(piece: piece) }
    .navigationDestination(isPresented: $seeing) { HandedInView(piece: piece) }
    .navigationDestination(isPresented: $comparing) {
      if let before = piece.before { BeforeAfterView(piece: piece, before: before) }
    }
    .navigationDestination(isPresented: $listening) {
      if let recordings = session.recordings { ListenView(recording: recordings.recording(piece)) }
    }
    .onAppear { session.open(piece) }
  }
}

struct ResultCard: View {
  let piece: Piece

  var body: some View {
    let result = piece.result.result
    let look = LevelLook(piece.level)
    if !result.text.isEmpty {
      Card {
        Text("Your Result").font(.subheadline.weight(.semibold))
        Pair {
          Text(result.word.isEmpty ? result.text : result.word).font(.title.bold()).foregroundStyle(look.text)
        } trailing: {
          if let beside = result.percent ?? (result.word.isEmpty ? nil : result.text) {
            Text(beside).font(.title2.weight(.semibold))
          }
        }
        if let bar = result.bar {
          ProgressView(value: min(max(bar, 0), 100), total: 100)
            .tint(look.line)
            .scaleEffect(y: 2)
            .padding(.vertical, 8)
            .accessibilityHidden(true)
        }
        if piece.result.rubric == nil {
          ForEach(piece.result.competencies.filter { !$0.text.isEmpty }, id: \.id) { row in
            Divider().padding(.vertical, 10)
            Pair {
              VStack(alignment: .leading, spacing: 2) {
                Text(row.name)
                WhoseLine(whose: piece.whose(row))
              }
            } trailing: {
              Given(row: row)
            }
          }
        }
      }
    }
  }
}

/// A level given, and what it was before it was updated.
private struct Given: View {
  let row: ResultRow

  var body: some View {
    VStack(alignment: .trailing, spacing: 2) {
      Text(row.text.isEmpty ? "Not Graded" : row.text).fontWeight(.semibold).foregroundStyle(LevelLook(row.level).text)
      if let was = row.was { Text("Was " + was).font(.subheadline).foregroundStyle(Color.ink2) }
    }
  }

}
