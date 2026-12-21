import FullVisionKit
import StudentAPI
import SwiftUI

/// The student's report card: the year's grade, what makes it up, and every piece that came back.
struct LearningView: View {
  let page: ClassPage
  @Namespace private var rows
  @Environment(Session.self) private var session
  @State private var path: [Stop] = []

  enum Stop: Hashable { case piece(String), work(String), category(String) }

  var body: some View {
    NavigationStack(path: $path) {
      Screen {
        ClassName(page: page)
        if let learning = page.learning, !learning.empty {
          OverallCard(learning: learning)
          if learning.mode != .proficiency, !learning.categories.isEmpty {
            MakesUpCard(categories: learning.categories)
          }
        }
        WorkCard(page: page, pieces: page.listed, rows: rows)
        DemoNote()
      }
      .modifier(ClassHeader(page: page))
      // The Returned Work widget: that piece's feedback.
      .onChange(of: session.feedbackUp, initial: true) { _, id in
        guard let id, page.piece(id) != nil else { return }
        path = [.piece(id)]
        session.feedbackUp = nil
      }
      .navigationDestination(for: Stop.self) { stop in
        switch stop {
        case .piece(let id):
          if let piece = page.piece(id) {
            FeedbackView(piece: piece).navigationTransition(.zoom(sourceID: id, in: rows))
          }
        case .work(let id): if let piece = page.piece(id) { HandedInView(piece: piece) }
        case .category(let id):
          if let category = page.learning?.categories.first(where: { $0.id == id }) {
            CategoryView(page: page, category: category, rows: rows)
          }
        }
      }
    }
  }
}

private struct OverallCard: View {
  let learning: Learning

  var body: some View {
    let overall = learning.overall
    let words = overall.letter == nil || learning.mode == .proficiency ? overall.word : ""
    if overall.letter != nil || !words.isEmpty {
      Card {
        HStack(alignment: .firstTextBaseline, spacing: 16) {
          if words.isEmpty, let letter = overall.letter {
            Text(letter.grade).foregroundStyle(LevelLook(overall.level).text)
            Text(letter.pct)
            if letter.grade == "IE" { Text("In Progress").font(.headline) }
          } else {
            Text(words).foregroundStyle(LevelLook(overall.level).text)
          }
        }
        .font(.largeTitle.bold())
        .padding(.vertical, 8)
        .accessibilityElement(children: .combine)
        if let trend = learning.trend {
          Text((trend.dir.rawValue > 0 ? "Up from " : "Down from ") + trend.from + " a month ago").font(.subheadline)
        }
      }
    }
  }
}

typealias Category = Learning.categoriesPayloadPayload

extension Category {
  var counts: String? { weight.map { "Counts \($0.formatted())%" } }
}

private struct MakesUpCard: View {
  let categories: [Category]

  var body: some View {
    Card {
      CardTitle("What Makes Up Your Grade")
      ForEach(categories, id: \.id) { category in
        Divider()
        NavigationLink(value: LearningView.Stop.category(category.id)) {
          HStack(spacing: 12) {
            Pair {
              VStack(alignment: .leading, spacing: 2) {
                Text(category.name)
                if let counts = category.counts { Text(counts).font(.subheadline).foregroundStyle(Color.ink2) }
              }
            } trailing: {
              Text(category.text).fontWeight(.semibold).monospacedDigit()
            }
            Chevron()
          }
          .padding(.vertical, 8)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
      }
    }
  }
}

/// One category: its grade, and only its work.
private struct CategoryView: View {
  let page: ClassPage
  let category: Category
  let rows: Namespace.ID

  var body: some View {
    Screen {
      Card {
        Pair {
          Text(category.text).font(.largeTitle.bold())
        } trailing: {
          if let counts = category.counts { Text(counts).foregroundStyle(Color.ink2) }
        }
        .padding(.vertical, 8)
      }
      WorkCard(page: page, pieces: page.listed.filter { $0.assessment.category_id == category.id }, rows: rows)
    }
    .navigationTitle(category.name)
    .navigationBarTitleDisplayMode(.inline)
  }
}

private struct WorkCard: View {
  let page: ClassPage
  let pieces: [Piece]
  let rows: Namespace.ID
  @Environment(Session.self) private var session

  var body: some View {
    Card {
      CardTitle("Your Work")
      if pieces.isEmpty { Text("Nothing here yet.").padding(.vertical, 8) }
      ForEach(pieces) { piece in
        Divider()
        let row = WorkRow(piece: piece, countsAsZero: page.missingCountsAsZero, isNew: session.isNew(piece))
        if piece.isMissing {
          Button {
            session.showOnAssignments(piece.id)
          } label: {
            row
          }.buttonStyle(.plain)
        } else if piece.stand == .handedIn {
          NavigationLink(value: LearningView.Stop.work(piece.id)) { row }.buttonStyle(.plain)
        } else if piece.hasFeedback {
          NavigationLink(value: LearningView.Stop.piece(piece.id)) { row }
            .buttonStyle(.plain)
            .matchedTransitionSource(id: piece.id, in: rows)
        } else {
          row
        }
      }
    }
  }
}

private struct WorkRow: View {
  let piece: Piece
  let countsAsZero: Bool
  let isNew: Bool

  var body: some View {
    HStack(spacing: 12) {
      Circle()
        .fill(isNew ? Color.newDot : .clear)
        .frame(width: 9, height: 9)
        .accessibilityLabel("New")
        .accessibilityHidden(!isNew)
      VStack(alignment: .leading, spacing: 3) {
        Text(piece.title).fontWeight(.semibold)
        result
        let standing = piece.standing(countsAsZero: countsAsZero)
        if !standing.isEmpty { Text(standing).font(.subheadline).foregroundStyle(Color.ink2) }
      }
      Spacer(minLength: 8)
      if piece.isMissing || piece.stand == .handedIn || piece.hasFeedback { Chevron() }
    }
    .padding(.vertical, 10)
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private var result: some View {
    if piece.isMissing {
      Label("Missing", systemImage: "exclamationmark.circle.fill")
        .font(.subheadline.bold())
        .foregroundStyle(.white)
        .padding(.horizontal, 10)
        .padding(.vertical, 4)
        .background(Color.missing, in: .rect(cornerRadius: 8))
    } else if piece.stand == .handedIn {
      Text("Handed In").fontWeight(.semibold).foregroundStyle(Color.handedIn)
    } else if !piece.result.result.text.isEmpty {
      Text(piece.result.result.text).fontWeight(.semibold).foregroundStyle(LevelLook(piece.level).text)
    } else if piece.isExcused {
      Text("Excused").fontWeight(.semibold)
    }
  }
}
