import FullVisionKit
import StudentAPI
import SwiftUI

/// The teacher's bulletins as messages, oldest first, under the days they were posted. It opens at the top of the page
/// (docs/decisions/2026-12-05-bulletins-open-at-top.md).
struct BulletinsView: View {
  let page: ClassPage
  @Environment(Session.self) private var session
  @Environment(\.scenePhase) private var phase

  var body: some View {
    NavigationStack {
      Group {
        if let bulletins = session.bulletins, let list = bulletins.list {
          if list.isEmpty { none } else { Feed(page: page, bulletins: bulletins) }
        } else if session.bulletins?.failed == true {
          DidNotLoad(title: "Your Bulletins Didn’t Load") { await session.bulletins?.read() }
        } else {
          ProgressView("Getting your bulletins…").frame(maxWidth: .infinity, maxHeight: .infinity)
        }
      }
      .background(.white)
      .modifier(ClassHeader(page: page))
    }
    // Asked again every 30 seconds while the student is looking.
    .task(id: phase) {
      guard phase == .active, session.demo == nil else { return }
      while !Task.isCancelled {
        await session.bulletins?.read(olderThan: 5)
        try? await Task.sleep(for: .seconds(30))
      }
    }
  }

  private var none: some View {
    ScrollView {
      ClassName(page: page)
      ContentUnavailableView(
        "No Bulletins Yet", systemImage: "megaphone", description: Text("Bulletins from your teacher will show here.")
      )
      .containerRelativeFrame(.vertical) { height, _ in height * 0.8 }
    }
  }
}

private struct Feed: View {
  let page: ClassPage
  let bulletins: Bulletins
  @Environment(Session.self) private var session
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var place = ScrollPosition(edge: .top)

  var body: some View {
    let feed = bulletins.feed()
    ScrollViewReader { scroller in
      ScrollView {
        LazyVStack(alignment: .leading, spacing: 10) {
          ClassName(page: page)
          ForEach(feed) { entry in
            VStack(alignment: .leading, spacing: 10) {
              if entry.startsNew { NewLine() }
              if let day = entry.day {
                Text(day).font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2).padding(.top, 6).frame(
                  maxWidth: .infinity
                )
                .accessibilityAddTraits(.isHeader)
              }
              Bubble(bulletin: entry.bulletin, page: page, bulletins: bulletins)
            }
            .id(entry.id)
            .transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity))
          }
          DemoNote().padding(.top, 12)
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 24)
        .frame(maxWidth: 720)
        .frame(maxWidth: .infinity)
        .animation(.snappy, value: feed.map(\.id))
      }
      .scrollPosition($place)
      .safeAreaInset(edge: .top, spacing: 8) {
        if let reminder = bulletins.reminder {
          ReminderBar(reminder: reminder) {
            withAnimation(still ? nil : .default) { scroller.scrollTo(reminder.id, anchor: .top) }
          } hide: {
            withAnimation(.snappy) { bulletins.hide(reminder) }
          }
          .id(reminder.id)
          .transition(still ? .opacity : .scale(scale: 0.96).combined(with: .opacity))
        }
      }
      .onChange(of: session.section) {
        if session.section == .bulletins { place.scrollTo(edge: .top) }
      }
    }
  }
}

/// The line above the first bulletin the student has not seen.
private struct NewLine: View {
  var body: some View {
    HStack(spacing: 8) {
      line
      Text("New").font(.footnote.bold()).foregroundStyle(Color(hex: 0xC0000F)).accessibilityAddTraits(.isHeader)
      line
    }
  }
  private var line: some View { Color(hex: 0xD70015).opacity(0.35).frame(height: 1) }
}

/// The reminder the teacher pinned, held at the top. Its words bring it into view; the circle hides it here.
private struct ReminderBar: View {
  let reminder: Bulletin
  let open: () -> Void
  let hide: () -> Void
  @State private var ticked = false

  var body: some View {
    HStack(spacing: 10) {
      Button(action: open) {
        HStack(spacing: 10) {
          Image(systemName: "pin.fill").accessibilityHidden(true)
          VStack(alignment: .leading, spacing: 2) {
            Text(words).font(.subheadline.bold()).lineLimit(2).multilineTextAlignment(.leading)
            if let until = Day(reminder.pinned_until) {
              Text("Until " + until.weekday).font(.footnote.weight(.semibold))
            }
          }
          Spacer(minLength: 0)
        }
        .contentShape(.rect)
      }
      .accessibilityHint("Shows the reminder")
      Button("Hide This Reminder", systemImage: ticked ? "checkmark.circle.fill" : "circle") {
        ticked = true
        Task {
          try? await Task.sleep(for: .milliseconds(250))
          hide()
        }
      }
      .labelStyle(.iconOnly)
      .font(.title2)
      .contentTransition(.symbolEffect(.replace))
      .frame(minWidth: 44, minHeight: 44)
      .disabled(ticked)
    }
    .buttonStyle(.plain)
    .padding(.vertical, 8)
    .padding(.leading, 14)
    .padding(.trailing, 6)
    .foregroundStyle(Color(hex: 0x2B1D00))
    .background(Color(hex: 0xFFC400), in: .rect(cornerRadius: 16))
    .shadow(color: Color(hex: 0x785000).opacity(0.28), radius: 9, y: 4)
    .padding(.horizontal, 12)
    .frame(maxWidth: 720)
    .sensoryFeedback(.success, trigger: ticked) { _, on in on }
  }

  private var words: String {
    let line = reminder.body.split(separator: "\n").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? ""
    return line.isEmpty ? "Reminder" : line
  }
}

private struct Bubble: View {
  let bulletin: Bulletin
  let page: ClassPage
  let bulletins: Bulletins
  @Environment(\.scenePhase) private var phase
  @State private var inView = false

  private var isReminder: Bool { bulletin.kind == "reminder" }

  var body: some View {
    BulletinBubble(
      content, pages: bulletins.pages,
      holdsActions: bulletin.reactions_on || bulletin.assessment_id != nil || bulletin.link_url != nil
    ) {
      if isReminder, let piece = bulletin.assessment_id.flatMap(page.piece) { LinkedPiece(piece: piece, page: page) }
    } reactions: {
      if bulletin.reactions_on { reactions }
    }
    // Seen once most of it, or as much as fits, has been on screen for a moment (s/seen-watch.ts).
    .onGeometryChange(for: Bool.self) { row in
      guard let screen = row.bounds(of: .scrollView) else { return false }
      let height = screen.intersection(CGRect(origin: .zero, size: row.size)).height
      return height >= 0.6 * min(row.size.height, screen.height)
    } action: {
      inView = $0
    }
    .task(id: inView && phase == .active) {
      guard inView, phase == .active, (try? await Task.sleep(for: .milliseconds(600))) != nil else { return }
      bulletins.saw(bulletin)
    }
  }

  /// What the bubble draws, from what the server sent.
  private var content: BulletinContent {
    BulletinContent(
      isReminder: isReminder, words: bulletin.body, until: Day(bulletin.pinned_until)?.withWeekday,
      link: BulletinLink(title: bulletin.link_title ?? "", address: bulletin.link_url),
      files: bulletin.files.sorted { $0.position < $1.position }.map {
        BulletinAttachment(id: $0.id, isPhoto: $0.kind == "photo", title: $0.title, pageCount: $0.page_count)
      },
      time: (Day.moment(bulletin.posted_at).map(Day.time) ?? "") + (bulletin.edited_at == nil ? "" : " · Edited"))
  }

  private var reactions: some View {
    let chosen = bulletins.reaction(to: bulletin)
    return Flow(spacing: 6) {
      ForEach(Bulletins.Reaction.allCases, id: \.self) { word in
        let isOn = chosen == word
        Button {
          bulletins.react(word, to: bulletin)
        } label: {
          Text(word.label).font(.subheadline.weight(.semibold)).foregroundStyle(isOn ? .white : Color.ink)
            .padding(.horizontal, 12).frame(minHeight: 44)
            .background(isOn ? Color.action : .white, in: .rect(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .animation(.snappy(duration: 0.2), value: chosen)
    .sensoryFeedback(.selection, trigger: chosen)
  }
}

/// The piece a reminder is about, as its card's band and name. A tap opens its card.
private struct LinkedPiece: View {
  let piece: Piece
  let page: ClassPage
  @Environment(Session.self) private var session

  var body: some View {
    if (page.toDo + page.comingUp).contains(where: { $0.id == piece.id }) {
      Button {
        session.showOnAssignments(piece.id)
      } label: {
        card(opens: true)
      }.buttonStyle(.plain)
    } else {
      card(opens: false)
    }
  }

  private func card(opens: Bool) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      if let standing = Standing(piece, today: page.today) { Band(standing: standing) }
      HStack {
        Text(piece.title).fontWeight(.semibold).multilineTextAlignment(.leading)
        Spacer(minLength: 0)
        if opens { Chevron() }
      }
      .padding(12)
    }
    .background(.white)
    .clipShape(.rect(cornerRadius: 12))
    .contentShape(.rect)
  }
}
