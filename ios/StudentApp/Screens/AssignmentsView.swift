import FullVisionKit
import StudentAPI
import SwiftUI

struct AssignmentsView: View {
  let page: ClassPage
  @Environment(Session.self) private var session
  @State private var comingUp = false
  @State private var path: [AssignmentCard.Stop] = []
  @State private var opened: Set<AssignmentGroup> = []
  @State private var words = ""

  var body: some View {
    NavigationStack(path: $path) {
      ScrollViewReader { scroller in
        // The column is lazy, so a long list fetches a card's handout only as the card comes near.
        Screen(lazy: true) {
          ClassName(page: page)
          if words.trimmingCharacters(in: .whitespaces).isEmpty {
            Switcher(
              name: "Assignments", chosen: $comingUp,
              choices: [("To Do \(page.toDoCount)", false), ("Coming Up \(page.comingUpCount)", true)],
              alert: page.hasMissing ? false : nil)
            if !comingUp { ReminderOffer() }
            let groups = page.groups(comingUp: comingUp) { session.quizzes?.offer($0) == .see }
            ForEach(groups) { group in
              GroupHeader(group: group, open: !group.kind.folds || opened.contains(group.kind)) {
                if opened.contains(group.kind) { opened.remove(group.kind) } else { opened.insert(group.kind) }
              }
              if !group.kind.folds || opened.contains(group.kind) {
                ForEach(group.pieces) {
                  AssignmentCard(piece: $0, page: page).id(Place(piece: $0.id, group: group.kind))
                }
              }
            }
            if groups.isEmpty || groups.allSatisfy(\.kind.folds) { nothing }
          } else {
            let found = page.found(words)
            Text(found.count == 1 ? "1 Result" : "\(found.count) Results").font(.headline).foregroundStyle(Color.ink2)
            ForEach(found) { AssignmentCard(piece: $0, page: page) }
          }
          DemoNote()
        }
        .onChange(of: session.bringUp, initial: true) { _, id in
          guard let id, let piece = page.piece(id) else { return }
          path = []
          words = ""
          comingUp = page.comingUp.contains { $0.id == id }
          let group = page.group(of: piece, waiting: session.quizzes?.offer(piece) == .see)
          opened.insert(group)
          // After the tab, the switch and the group have changed and the column is laid out again.
          Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(350))
            withAnimation { scroller.scrollTo(Place(piece: id, group: group), anchor: .top) }
          }
          session.bringUp = nil
        }
      }
      .searchable(text: $words, prompt: "Search Assignments")
      .modifier(ClassHeader(page: page))
      .navigationDestination(for: AssignmentCard.Stop.self) { stop in
        switch stop {
        case .feedback(let id): if let piece = page.piece(id) { FeedbackView(piece: piece) }
        case .work(let id): if let piece = page.piece(id) { HandedInView(piece: piece) }
        case .rubric(let id): if let piece = page.piece(id) { WholeRubricView(piece: piece) }
        case .recording(let id):
          if let piece = page.piece(id), let recordings = session.recordings {
            RecordingView(recording: recordings.recording(piece))
          }
        }
      }
    }
  }

  @ViewBuilder private var nothing: some View {
    if comingUp {
      Text("Nothing Coming Up").frame(maxWidth: .infinity).padding(.vertical, 48)
    } else {
      VStack(spacing: 12) {
        Image(systemName: "checkmark.circle.fill").font(.largeTitle).foregroundStyle(LevelLook(3).line)
        Text("Nothing Due").font(.title3.bold())
        if !page.comingUp.isEmpty {
          Button("View Coming Up", systemImage: "calendar") { comingUp = true }.buttonStyle(.bordered)
        }
      }
      .frame(maxWidth: .infinity)
      .padding(.vertical, 48)
    }
  }
}

/// A group's name and how many are in it. Missing is red; Handed In folds and opens with a tap.
struct GroupHeader: View {
  let group: PieceGroup
  let open: Bool
  let toggle: () -> Void

  var body: some View {
    let title = HStack(spacing: 8) {
      Text(group.kind.title).font(.title3.bold())
        .foregroundStyle(group.kind == .missing ? Color.missing : Color.ink)
      Text("\(group.pieces.count)").font(.title3).foregroundStyle(Color.ink2)
      Spacer()
      if group.kind.folds {
        Image(systemName: "chevron.right").font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2)
          .rotationEffect(.degrees(open ? 90 : 0))
      }
    }
    .padding(.top, 8)
    if group.kind.folds {
      Button(action: toggle) { title.contentShape(.rect) }
        .buttonStyle(.plain)
        .accessibilityLabel("\(group.kind.title), \(group.pieces.count)")
        .accessibilityValue(open ? "Open" : "Closed")
        .accessibilityHint(open ? "Hides them" : "Shows them")
        .accessibilityAddTraits(.isHeader)
    } else {
      title.accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
    }
  }
}

/// A card is a new one in each group. As the same one, it moved to Handed In with its old look and buttons.
private struct Place: Hashable { let piece: String, group: AssignmentGroup }

struct AssignmentCard: View {
  enum Stop: Hashable { case feedback(String), work(String), rubric(String), recording(String) }

  let piece: Piece
  let page: ClassPage
  @Environment(Session.self) private var session
  @State private var calendar = false

  var body: some View {
    card
      // Touch and hold a card: Add to Calendar, while the day it is due is still ahead.
      .contextMenu {
        if let day = piece.calendarDay, day >= page.today.date {
          Button("Add to Calendar", systemImage: "calendar.badge.plus") { calendar = true }
        }
      }
      .sheet(isPresented: $calendar) {
        if let day = piece.calendarDay {
          AddToCalendar(
            title: piece.title, due: day, notes: piece.calendarNotes(page.name),
            alertAt: session.outside.choices.dayBefore ?? 16 * 60
          ) { calendar = false }
          .ignoresSafeArea()
        }
      }
  }

  private var card: some View {
    Card(padding: 0) {
      let quiz = session.quizzes?.offer(piece)
      let writes = Day(session.quizzes?.items?[piece.id]?.writes_on)
      if let standing = Standing(piece, today: page.today, due: writes, sent: quiz == .tryAgain || quiz == .see) {
        Band(standing: standing)
      }
      VStack(alignment: .leading, spacing: 12) {
        VStack(alignment: .leading, spacing: 2) {
          if let unit = piece.assessment.module_name { Text(unit).font(.subheadline).foregroundStyle(Color.ink2) }
          Text(piece.title).font(.title3.bold()).accessibilityAddTraits(.isHeader)
          if piece.isLate { Text("Late").font(.subheadline.weight(.semibold)).foregroundStyle(LevelLook(1).text) }
          if started { Started() }
          if piece.isMissing, piece.isClosed {
            Text(piece.closedWords).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2)
          }
        }
        if let plan = piece.plan { PlanFromLastTime(plan: plan) }
        if piece.stand == .handedIn {
          if let group = piece.group, group.sent { groupSent(group) }
          if piece.takesSound { recordingLink }
          if piece.work?.sent != nil, !piece.takesSound || (piece.work?.sent?.pages ?? 0) > 0 {
            NavigationLink(value: Stop.work(piece.id)) {
              wide(piece.work?.sent?.can_change == true ? "View or Change Work" : "View Work", "eye")
            }
            .buttonStyle(.bordered)
          }
        } else {
          if let words = piece.assessment.description { Text(words) }
          ForEach(piece.assessment.resources ?? [], id: \.id) { HandoutView(handout: $0) }
          if piece.stand == .revise { toRevise }
          // How it will be graded, before the work goes in (s/page-view.ts, rubricLinkHtml).
          if [.toDo, .missing].contains(piece.stand), piece.result.rubric?.rows.isEmpty == false {
            NavigationLink(value: Stop.rubric(piece.id)) {
              HStack {
                Label("View Rubric", systemImage: "tablecells")
                Spacer()
                Chevron()
              }
              .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .foregroundStyle(Color.action)
            .fontWeight(.semibold)
          }
          if let quiz {
            quizButton(quiz)
          } else {
            if let group = piece.group {
              Text("\(group.members) in your group. One member hands it in for the whole group.")
            }
            handIn
            if piece.takesSound { recordingLink }
          }
          if piece.stand == .revise, piece.work?.sent != nil {
            NavigationLink(value: Stop.work(piece.id)) { wide("View First Version", "eye") }.buttonStyle(.bordered)
          }
        }
        if piece.hasFeedback {
          NavigationLink(value: Stop.feedback(piece.id)) { wide("View Feedback", "text.bubble") }.buttonStyle(
            .bordered)
        }
      }
      .controlSize(.large)
      .padding(16)
    }
  }

  /// Begun and not handed in: a quiz to carry on, a recording saved, or work on its way in.
  private var started: Bool {
    guard [.toDo, .missing, .revise].contains(piece.stand) else { return false }
    return session.quizzes?.offer(piece) == .carryOn || session.handIns?.all[piece.id]?.isUnderWay == true
      || session.recordings?.summary(piece.id)?.status == "draft" || piece.work?.sending != nil
  }

  /// Record Work, Keep Going or Your Recording: prominent when it is the only way to hand it in.
  @ViewBuilder private var recordingLink: some View {
    let button = session.recordings?.button(piece.id) ?? (words: "Record Work", icon: "mic")
    let main = !piece.takesWork && piece.stand != .handedIn && piece.stand != .back
    if main {
      NavigationLink(value: Stop.recording(piece.id)) { wide(button.words, button.icon) }.buttonStyle(
        .borderedProminent)
    } else {
      NavigationLink(value: Stop.recording(piece.id)) { wide(button.words, button.icon) }.buttonStyle(.bordered)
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
      Said(
        text: [words, criteria.isEmpty ? "" : "Revise: " + criteria.joined(separator: ", ")].filter { !$0.isEmpty }
          .joined(separator: "\n\n"))
    }
  }

  /// A group's work, in (s/page-view.ts, groupBlockHtml): when and how many photos, and who sent it. Counts only: the
  /// server sends no group-mate's name. Add Page while it is open and none of the pages are the student's.
  @ViewBuilder private func groupSent(_ group: GroupWork) -> some View {
    let pages = group.pages ?? 0
    let when = Day.moment(group.first_sent_at).map { "Handed In " + Day($0).short } ?? "Handed In"
    VStack(alignment: .leading, spacing: 4) {
      Text(
        [when, pages > 0 ? "\(pages) \(pages == 1 ? "photo" : "photos")" : ""].filter { !$0.isEmpty }.joined(
          separator: " · ")
      )
      .fontWeight(.semibold)
      Text(
        "\(group.members) in your group. "
          + (group.you_sent == true ? "You handed in pages for the group." : "A group member handed it in."))
    }
    .accessibilityElement(children: .combine)
    if piece.takesWork, (piece.work?.sent?.pages ?? 0) == 0 {
      BigButton("Add Page", systemImage: "plus") { session.handIns?.open(piece, .new) }
    }
  }

  @ViewBuilder private func quizButton(_ offer: Quizzes.Offer) -> some View {
    let open: () -> Void = { session.quizzes?.take(piece, line: piece.due.map { "Due " + $0.withWeekday } ?? "") }
    switch offer {
    case .opens(let day): Locked(words: "Opens " + day.short)
    case .closed: Locked(words: "Closed")
    case .start: BigButton("Start Quiz", systemImage: "pencil.and.list.clipboard", prominent: true, action: open)
    case .carryOn: BigButton("Continue Quiz", systemImage: "arrow.right", prominent: true, action: open)
    case .tryAgain: BigButton("Retake Quiz", systemImage: "arrow.clockwise", prominent: true, action: open)
    case .see: BigButton("View Quiz", systemImage: "eye", action: open)
    }
  }

  @ViewBuilder private var handIn: some View {
    let way: Way = piece.stand == .revise ? .revision : .new
    if let mine = session.handIns?.all[piece.id], mine.isUnderWay {
      BigButton(
        mine.step == .sending ? "Handing In…" : "Finish Handing In", systemImage: "tray.and.arrow.up", prominent: true
      ) {
        session.handIns?.open(piece, way)
      }
    } else if piece.takesWork {
      BigButton(
        way == .revision ? "Hand In Revision" : "Hand In Work", systemImage: "tray.and.arrow.up", prominent: true
      ) {
        session.handIns?.open(piece, way)
      }
    } else if piece.isClosed {
      Locked(words: "Hand In on Paper")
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
    case .waiting: "hourglass"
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
    case .past, .waiting, .closed: Color(hex: 0x636366)
    case .soon: Color(hex: 0xFFC400)
    case .later: .action
    case .revise: .revise
    case .handedIn: .handedIn
    }
  }
}

/// Started: work begun and not handed in, in its due-date place.
private struct Started: View {
  var body: some View {
    Label("Started", systemImage: "pencil.line").font(.footnote.weight(.semibold)).foregroundStyle(Color.action)
      .padding(.horizontal, 8).padding(.vertical, 3)
      .background(Color.action.opacity(0.1), in: .rect(cornerRadius: 8))
      .padding(.top, 4)
  }
}
