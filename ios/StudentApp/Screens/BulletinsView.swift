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
          didNotLoad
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
      ContentUnavailableView("No Bulletins Yet", systemImage: "megaphone", description: Text("Bulletins from your teacher will show here."))
        .containerRelativeFrame(.vertical) { height, _ in height * 0.8 }
    }
  }
  private var didNotLoad: some View {
    ContentUnavailableView {
      Label("Your Bulletins Didn’t Load", systemImage: "wifi.exclamationmark")
    } description: {
      Text("Check your internet and try again.")
    } actions: {
      Button("Try Again", systemImage: "arrow.clockwise") { Task { await session.bulletins?.read() } }.buttonStyle(.borderedProminent)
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
                Text(day).font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2).padding(.top, 6).frame(maxWidth: .infinity)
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
          ReminderBar(reminder: reminder) { withAnimation(still ? nil : .default) { scroller.scrollTo(reminder.id, anchor: .top) } } hide: {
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
            if let until = Day(reminder.pinned_until) { Text("Until " + until.weekday).font(.footnote.weight(.semibold)) }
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
    HStack(spacing: 0) {
      VStack(alignment: .leading, spacing: 8) {
        kind
        if !bulletin.body.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { Text(verbatim: bulletin.body) }
        if isReminder, let piece = bulletin.assessment_id.flatMap(page.piece) { LinkedPiece(piece: piece, page: page) }
        if let url = Self.webAddress(bulletin.link_url) { WebsiteCard(title: bulletin.link_title ?? "", url: url) }
        ForEach(bulletin.files.sorted { $0.position < $1.position }, id: \.id) { BulletinFileView(file: $0, pages: bulletins.pages) }
        if bulletin.reactions_on { reactions }
        Text(time).font(.caption).foregroundStyle(Color.ink2).frame(maxWidth: isWide ? .infinity : nil, alignment: .trailing)
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 10)
      .background(
        isReminder ? Color(hex: 0xFFF1C2) : Color(hex: 0xE9E9EB),
        in: .rect(topLeadingRadius: 20, bottomLeadingRadius: 6, bottomTrailingRadius: 20, topTrailingRadius: 20)
      )
      .frame(maxWidth: 520, alignment: .leading)
      Spacer(minLength: isWide ? 32 : 56)
    }
    .accessibilityElement(children: .contain)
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

  /// One with something to press takes the width.
  private var isWide: Bool { !bulletin.files.isEmpty || bulletin.link_url != nil || bulletin.reactions_on || bulletin.assessment_id != nil }

  @ViewBuilder private var kind: some View {
    if isReminder {
      Label("Reminder" + (Day(bulletin.pinned_until).map { " · Until " + $0.withWeekday } ?? ""), systemImage: "pin.fill")
        .font(.footnote.weight(.semibold)).foregroundStyle(Color(hex: 0x8A4B00))
    } else if bulletin.link_url == nil, bulletin.files.count == 1, bulletin.files[0].kind == "photo" {
      Text("Photo of the Board").font(.footnote.weight(.semibold))
    }
  }

  private var time: String {
    (Day.moment(bulletin.posted_at).map(Day.time) ?? "") + (bulletin.edited_at == nil ? "" : " · Edited")
  }

  private var reactions: some View {
    let chosen = bulletins.reaction(to: bulletin)
    return Flow(spacing: 6) {
      ForEach(Bulletins.Reaction.allCases, id: \.self) { word in
        let isOn = chosen == word
        Button { bulletins.react(word, to: bulletin) } label: {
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

  /// Nil for anything that is not a web address: then there is no card that could open it.
  static func webAddress(_ text: String?) -> URL? {
    guard let url = text.flatMap(URL.init(string:)), ["http", "https"].contains(url.scheme?.lowercased()), url.host()?.isEmpty == false
    else { return nil }
    return url
  }
}

/// The piece a reminder is about, as its card's band and name. A tap opens its card.
private struct LinkedPiece: View {
  let piece: Piece
  let page: ClassPage
  @Environment(Session.self) private var session

  var body: some View {
    if (page.toDo + page.comingUp).contains(where: { $0.id == piece.id }) {
      Button { session.showOnAssignments(piece.id) } label: { card(opens: true) }.buttonStyle(.plain)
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

/// A link, by the site's name. It asks before it opens the website.
private struct WebsiteCard: View {
  let title: String
  let url: URL
  @Environment(\.openURL) private var openURL
  @State private var asking = false

  var body: some View {
    Button { asking = true } label: {
      HStack(spacing: 10) {
        VStack(alignment: .leading, spacing: 2) {
          Text(title.isEmpty ? site : title).fontWeight(.semibold)
          Text(site).font(.footnote).foregroundStyle(Color.ink2)
        }
        .multilineTextAlignment(.leading)
        Spacer(minLength: 0)
        Image(systemName: "safari").font(.title3).foregroundStyle(Color.action).accessibilityHidden(true)
      }
      .padding(12)
      .background(.white, in: .rect(cornerRadius: 12))
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityHint("Opens a website")
    .alert("Open This Website?", isPresented: $asking) {
      Button("Cancel", role: .cancel) {}
      Button("Open Website") { openURL(url) }.keyboardShortcut(.defaultAction)
    } message: {
      Text(verbatim: String(url.absoluteString.prefix(300)))
    }
  }

  private var site: String { (url.host() ?? "").replacing(/^www\./.ignoresCase(), with: "") }
}

/// A photo, or a PDF's pages to swipe through. A tap opens it full size.
private struct BulletinFileView: View {
  let file: BulletinFile
  let pages: SharedPages
  @State private var at = 0
  @State private var open = false

  private var count: Int { min(max(1, file.page_count), 20) }
  private var title: String { file.title.isEmpty ? (file.kind == "photo" ? "Photo" : "File") : file.title }

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      TabView(selection: $at) {
        ForEach(0..<count, id: \.self) { n in
          Button { open = true } label: { SharedPage(file: file.id, at: n, open: open, pages: pages) }
            .buttonStyle(.plain)
            .accessibilityLabel(count == 1 ? title : "\(title), page \(n + 1) of \(count)")
            .accessibilityHint("Opens it full size")
            .tag(n)
        }
      }
      .tabViewStyle(.page(indexDisplayMode: .never))
      .frame(height: 220)
      .background(Color(hex: 0xECEEF2))
      .clipShape(.rect(cornerRadius: 12))
      .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.hairline) }
      if count > 1 || title != "Photo" {
        Text(title + (count > 1 ? " · Page \(at + 1) of \(count)" : "")).font(.footnote).foregroundStyle(Color.ink2)
          .accessibilityHidden(true)
      }
    }
    .sheet(isPresented: $open) { PagesReader(title: title, at: at) { await pages.pdf(file.id) } }
  }
}

/// One page's picture, fetched as it comes near. One that did not come is asked for again when it is opened or closed.
private struct SharedPage: View {
  let file: String
  let at: Int
  let open: Bool
  let pages: SharedPages
  @State private var image: UIImage?

  var body: some View {
    Group {
      if let image { Image(uiImage: image).resizable().scaledToFit() } else { ProgressView() }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .contentShape(.rect)
    .task(id: open) { if image == nil { image = await pages.preview(file, at) } }
  }
}
