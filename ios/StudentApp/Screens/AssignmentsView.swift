import StudentAPI
import SwiftUI

struct AssignmentsView: View {
  let page: ClassPage
  @Environment(Session.self) private var session
  @State private var comingUp = false
  @State private var path: [AssignmentCard.Stop] = []

  var body: some View {
    NavigationStack(path: $path) {
      ScrollViewReader { scroller in
        Screen {
          ClassName(page: page)
          Switcher(
            name: "Assignments", chosen: $comingUp,
            choices: [("To Do \(page.toDoCount)", false), ("Coming Up \(page.comingUpCount)", true)])
          let pieces = comingUp ? page.comingUp : page.toDo
          // Lazy, so a long list fetches a card's handout only as the card comes near.
          LazyVStack(spacing: 16) {
            ForEach(pieces) { AssignmentCard(piece: $0, page: page).id($0.id) }
          }
          if pieces.isEmpty { nothing }
          DemoNote()
        }
        .onChange(of: session.bringUp, initial: true) { _, id in
          guard let id else { return }
          path = []
          comingUp = page.comingUp.contains { $0.id == id }
          scroller.scrollTo(id, anchor: .top)
          session.bringUp = nil
        }
      }
      .modifier(ClassHeader(page: page))
      .navigationDestination(for: AssignmentCard.Stop.self) { stop in
        switch stop {
        case .feedback(let id): if let piece = page.piece(id) { FeedbackView(piece: piece) }
        case .work(let id): if let piece = page.piece(id) { HandedInView(piece: piece) }
        }
      }
    }
  }

  @ViewBuilder private var nothing: some View {
    if comingUp {
      Text("Nothing coming up yet.").frame(maxWidth: .infinity).padding(.vertical, 48)
    } else {
      VStack(spacing: 12) {
        Image(systemName: "checkmark.circle.fill").font(.largeTitle).foregroundStyle(LevelLook(3).line)
        Text("All caught up").font(.title3.bold())
        if !page.comingUp.isEmpty {
          Button("See What’s Coming Up", systemImage: "calendar") { comingUp = true }.buttonStyle(.bordered)
        }
      }
      .frame(maxWidth: .infinity)
      .padding(.vertical, 48)
    }
  }
}

struct AssignmentCard: View {
  enum Stop: Hashable { case feedback(String), work(String) }

  let piece: Piece
  let page: ClassPage
  @Environment(Session.self) private var session

  var body: some View {
    Card(padding: 0) {
      if let standing = Standing(piece, today: page.today) { Band(standing: standing) }
      VStack(alignment: .leading, spacing: 12) {
        VStack(alignment: .leading, spacing: 2) {
          if let unit = piece.assessment.module_name { Text(unit).font(.subheadline).foregroundStyle(Color.ink2) }
          Text(piece.title).font(.title3.bold()).accessibilityAddTraits(.isHeader)
          if piece.isLate { Text("Late").font(.subheadline.weight(.semibold)).foregroundStyle(LevelLook(1).text) }
          if piece.isMissing, piece.isClosed { Text(piece.closedWords).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2) }
        }
        if piece.stand == .handedIn {
          NavigationLink(value: Stop.work(piece.id)) {
            wide(piece.work?.sent?.can_change == true ? "See or Change It" : "See Your Work", "eye")
          }
          .buttonStyle(.bordered)
        } else {
          if let words = piece.assessment.description { Text(words) }
          ForEach(piece.assessment.resources ?? [], id: \.id) { HandoutView(handout: $0) }
          if piece.stand == .revise { toRevise }
          handIn
          if piece.stand == .revise, piece.work?.sent != nil {
            NavigationLink(value: Stop.work(piece.id)) { wide("See Your First Version", "eye") }.buttonStyle(.bordered)
          }
        }
        if piece.hasFeedback {
          NavigationLink(value: Stop.feedback(piece.id)) { wide("See Your Feedback", "text.bubble") }.buttonStyle(.bordered)
        }
      }
      .controlSize(.large)
      .padding(16)
    }
  }

  private func wide(_ words: String, _ icon: String) -> some View {
    Label(words, systemImage: icon).fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 28)
  }

  /// The teacher's words, and which criteria they are about.
  @ViewBuilder private var toRevise: some View {
    let criteria = page.toRevise(piece)
    let words = piece.revision?.what_to_fix ?? ""
    if !words.isEmpty || !criteria.isEmpty {
      Said(text: [words, criteria.isEmpty ? "" : "Revise: " + criteria.joined(separator: ", ")].filter { !$0.isEmpty }.joined(separator: "\n\n"))
    }
  }

  @ViewBuilder private var handIn: some View {
    let way: Way = piece.stand == .revise ? .revision : .new
    if let mine = session.handIns?.all[piece.id], mine.isUnderWay {
      BigButton(mine.step == .sending ? "Handing In…" : "Finish Handing In", systemImage: "tray.and.arrow.up", prominent: true) {
        session.handIns?.open(piece, way)
      }
    } else if piece.takesWork {
      BigButton(way == .revision ? "Hand In My Revision" : "Hand In My Work", systemImage: "tray.and.arrow.up", prominent: true) {
        session.handIns?.open(piece, way)
      }
    } else if piece.isClosed {
      Locked(words: "Hand this one in on paper")
    }
  }
}

/// The band across the top of a card. Each standing has its own word, icon and colour, all bright, so a student
/// scrolling past sees it (Colin, Dec 5 2026).
struct Band: View {
  let standing: Standing

  var body: some View {
    Pair {
      Label(standing.word, systemImage: icon).fontWeight(.bold)
    } trailing: {
      if !standing.when.isEmpty { Text(standing.when).fontWeight(.semibold) }
    }
    .font(.subheadline)
    .foregroundStyle(standing.kind == .soon ? Color(hex: 0x2B1D00) : .white)
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .background(colour)
    .accessibilityElement(children: .combine)
  }

  private var icon: String {
    switch standing.kind {
    case .missing: "exclamationmark.circle.fill"
    case .past: "circle.dashed"
    case .soon: "clock.fill"
    case .later: "calendar"
    case .closed: "lock.fill"
    case .revise: "arrow.clockwise"
    case .handedIn: "checkmark"
    }
  }
  private var colour: Color {
    switch standing.kind {
    case .missing: .missing
    case .past, .closed: Color(hex: 0x636366)
    case .soon: Color(hex: 0xFFC400)
    case .later: .action
    case .revise: .revise
    case .handedIn: .handedIn
    }
  }
}
