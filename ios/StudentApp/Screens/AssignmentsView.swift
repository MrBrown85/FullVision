import StudentAPI
import SwiftUI

struct AssignmentsView: View {
  let page: ClassPage
  @Environment(Session.self) private var session
  @State private var comingUp = false

  var body: some View {
    NavigationStack {
      ScrollViewReader { scroller in
        Screen {
          ClassName(page: page)
          Picker("Assignments", selection: $comingUp) {
            Text("To Do \(page.toDo.count)").tag(false)
            Text("Coming Up \(page.comingUp.count)").tag(true)
          }
          .pickerStyle(.segmented)
          .controlSize(.large)
          let pieces = comingUp ? page.comingUp : page.toDo
          // Lazy, so a long list fetches a card's handout only as the card comes near.
          LazyVStack(spacing: 16) {
            ForEach(pieces) { AssignmentCard(piece: $0, today: page.today).id($0.id) }
          }
          if pieces.isEmpty { nothing }
          DemoNote()
        }
        .onChange(of: session.bringUp, initial: true) { _, id in
          guard let id else { return }
          comingUp = false
          scroller.scrollTo(id, anchor: .top)
          session.bringUp = nil
        }
      }
      .modifier(ClassHeader(page: page))
      .navigationDestination(for: String.self) { id in
        if let piece = page.piece(id) { FeedbackView(piece: piece) }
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
  let piece: Piece
  let today: Day

  var body: some View {
    Card(padding: 0) {
      if let standing = Standing(piece, today: today) { Band(standing: standing) }
      VStack(alignment: .leading, spacing: 12) {
        VStack(alignment: .leading, spacing: 2) {
          if let unit = piece.assessment.module_name { Text(unit).font(.subheadline).foregroundStyle(Color.ink2) }
          Text(piece.title).font(.title3.bold()).accessibilityAddTraits(.isHeader)
          if piece.isLate { Text("Late").font(.subheadline.weight(.semibold)).foregroundStyle(LevelLook(1).text) }
        }
        if let words = piece.assessment.description { Text(words) }
        ForEach(piece.assessment.resources ?? [], id: \.id) { HandoutView(handout: $0) }
        if piece.result.feedbackOnly {
          NavigationLink(value: piece.id) { Label("See Your Feedback", systemImage: "text.bubble") }
            .buttonStyle(.bordered)
        }
      }
      .padding(16)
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
      Text(standing.when).fontWeight(.semibold)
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
    }
  }
  private var colour: Color {
    switch standing.kind {
    case .missing: .missing
    case .past: Color(hex: 0x636366)
    case .soon: Color(hex: 0xFFC400)
    case .later: .action
    }
  }
}
