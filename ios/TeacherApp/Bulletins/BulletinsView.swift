import FullVisionKit
import SwiftUI
import TeacherKit

/// The Bulletins tab (teacher-mobile/tab-bulletins.ts): the class's feed, written to from the composer at its foot,
/// as a conversation in Messages is.
struct BulletinsView: View {
  let model: Bulletins?

  var body: some View {
    if let model { BulletinFeedView(model: model) } else { LoadingScreen("Loading Bulletins", lines: .teacher) }
  }
}

/// What is open over the feed.
enum BulletinSheet: Identifiable {
  case seen(Rules.PhoneBulletin)

  var id: String {
    switch self {
    case .seen(let item): "seen " + item.id.rawValue
    }
  }
}

private struct BulletinFeedView: View {
  @Bindable var model: Bulletins
  @Environment(Teacher.self) private var teacher
  @Environment(\.scenePhase) private var phase
  @State private var deleting: Rules.PhoneBulletin?
  @State private var takingBack: Rules.PhoneBulletin?
  /// Whether the post being taken back had reached students when it was asked.
  @State private var reached = false
  /// The feed stays on the newest, at the bottom, while pictures arrive; until the teacher scrolls.
  @State private var following = true
  @State private var place = ScrollPosition(edge: .bottom)
  /// A finger is on the feed, or it is still rolling from one.
  @State private var held = false
  @State private var laid = Laid(tall: 0, room: 0, foot: 0, count: 0)
  /// Where the top of the feed belongs on the screen, and how many moves there are still under way.
  @State private var top: CGFloat?
  @State private var rides = 0
  @Environment(\.accessibilityReduceMotion) private var still

  private struct Following: Equatable {
    let classId: Door.ClassId?
    let isActive: Bool
  }

  /// How tall the bulletins are, and the page that holds them.
  private struct Laid: Equatable {
    let tall: CGFloat
    let room: CGFloat
    let foot: CGFloat
    let count: Int
  }

  /// Whether there are more than the screen holds. A feed that fits is never scrolled.
  private var overflows: Bool { laid.tall > laid.room + 1 }

  private var feed: Rules.PhoneBulletins? { model.feed }

  var body: some View {
    Group {
      if let feed, feed.state != .coming || !feed.bulletins.isEmpty {
        bulletins(feed).transition(.opacity)
      } else {
        LoadingScreen("Loading Bulletins", lines: .teacher).transition(.opacity)
      }
    }
    .animation(.smooth(duration: 0.2), value: feed == nil || feed?.state == .coming)
    .background(.white)
    .onChange(of: model.classId) { model.looked = "" }
    .task(id: teacher.version) { await model.read() }
    // Kept fresh while the tab shows.
    .task(id: Following(classId: model.classId, isActive: phase == .active)) {
      if phase == .active { await model.follow() }
    }
    .onDisappear { model.release() }
    .sheet(item: $model.sheet) { which in
      switch which {
      case .seen(let item): BulletinSeenSheet(model: model, item: item)
      }
    }
    .alert("Delete This Bulletin?", isPresented: .presence($deleting), presenting: deleting) { item in
      Button("Cancel", role: .cancel) {}
      Button("Delete", role: .destructive) { Task { await model.delete(item) } }
    } message: { _ in
      Text("It is removed from every student’s phone, with who has seen it. This cannot be undone.")
    }
    .alert("Take It Back?", isPresented: .presence($takingBack), presenting: takingBack) { item in
      Button("Cancel", role: .cancel) {}
      Button(reached ? "Delete It" : "Take It Back", role: .destructive) { Task { await takeBack(item) } }
    } message: { _ in
      Text(
        reached
          ? "Students may already have seen it. It will be deleted."
          : "It will not be posted, and students will never see it.")
    }
  }

  private func bulletins(_ feed: Rules.PhoneBulletins) -> some View {
    ScrollViewReader { scroller in
      // The room is read as the page is laid out, so the feed rides on the keyboard with the box.
      GeometryReader { page in feedScroll(feed, page, scroller) }
        // Over the feed, which is where it was when the search is done.
        .overlay { if !model.looked.isEmpty { found(feed) } }
        .safeAreaInset(edge: .top, spacing: 8) {
          pinned(feed, scroller)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
          if feed.state != .missing {
            VStack(spacing: 0) {
              if !model.isWriting {
                SearchAndWrite(words: $model.looked, isOn: $model.isLooking, name: "Write a Bulletin") {
                  model.composer.calling = true
                }
              }
              BulletinComposer(model: model, draft: model.composing, pieces: feed.work, today: feed.firstLastDay)
            }
          }
        }
        .refreshable { await model.refresh() }
    }
  }

  /// The bulletins Search finds, the newest by the words looked for.
  private func found(_ feed: Rules.PhoneBulletins) -> some View {
    let items = feed.bulletins.filter { isFound(model.looked, in: $0.sought) }
    return ScrollView {
      VStack(alignment: .leading, spacing: 6) { days(items) }.padding(.horizontal, 16).padding(.vertical, 12)
    }
    .defaultScrollAnchor(.bottom)
    .scrollDismissesKeyboard(.interactively)
    .overlay { if items.isEmpty { ContentUnavailableView.search(text: model.looked) } }
    .background(.white)
  }

  private func feedScroll(_ feed: Rules.PhoneBulletins, _ page: GeometryProxy, _ scroller: ScrollViewProxy) -> some View
  {
    let (room, foot) = (page.size.height, page.frame(in: .global).maxY)
    let count = feed.bulletins.count
    return ScrollView {
      // Not a lazy one: that guesses how tall the bulletins off the screen are, and each new guess moved the feed.
      VStack(alignment: .leading, spacing: 6) { rows(feed) }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        // The bulletins above one deleted close down on those below it; one added is brought in by the ride.
        .animation(count < laid.count ? move : nil, value: count)
        .modifier(FeedRide(top: top ?? 0, riding: rides > 0))
        .onGeometryChange(for: Laid.self) {
          Laid(tall: $0.size.height, room: room, foot: foot, count: count)
        } action: {
          lay($0)
        }
        // Fewer than fill the screen sit at its foot by layout: there is nothing to scroll, so nothing slips.
        .frame(minHeight: room, alignment: .bottom)
        // As in Messages, a tap on the bulletins puts the keyboard away. What is typed stays in the box.
        .contentShape(.rect)
        .gesture(TapGesture().onEnded { model.composer.writing = false }, isEnabled: model.composer.writing)
    }
    .scrollPosition($place)
    .showsBulletinTimes()
    .defaultScrollAnchor(.bottom)
    .scrollDismissesKeyboard(.interactively)
    // A finger on the feed holds it where it is; left at the newest, it follows again.
    .onScrollPhaseChange { _, now, at in
      if now == .interacting {
        (following, held, rides) = (false, true, 0)
      } else if now == .idle, rides == 0 {
        // From a finger, or a tap on the status bar.
        let page = at.geometry
        held = false
        if page.contentSize.height + page.contentInsets.bottom - page.visibleRect.maxY < 40 {
          toNewest()
        } else {
          following = false
        }
      }
    }
    .onChange(of: feed.bulletins.last?.id) { toNewest() }
    // As Messages does, writing shows the newest bulletin above the composer, or the one being edited.
    .onChange(of: model.composer.writing) { _, writing in
      guard writing, model.editing == nil else { return }
      toNewest()
    }
    .onChange(of: model.editing?.editing?.id) { was, editing in
      if let editing {
        following = false
        if overflows { withAnimation(move) { scroller.scrollTo(editing, anchor: .bottom) } }
      } else if was == feed.bulletins.last?.id {
        toNewest()
      }
    }
  }

  private func pinned(_ feed: Rules.PhoneBulletins, _ scroller: ScrollViewProxy) -> some View {
    ZStack {
      if let reminder = feed.reminder {
        PinnedBar(
          body: reminder.words, until: reminder.until.isEmpty ? nil : reminder.until
        ) {
          following = false
          if overflows { withAnimation(move) { scroller.scrollTo(reminder.id, anchor: .top) } }
        } hide: {
          Task { await model.hideReminder(reminder.id) }
        }
        .id(reminder.id)
        .transition(still ? .opacity : .scale(scale: 0.96).combined(with: .opacity))
      }
    }
    .animation(.snappy(duration: 0.3), value: feed.reminder?.id)
  }

  private var move: Animation? { still ? nil : .snappy(duration: 0.3) }

  /// Back to the newest from further up. A feed already there is kept there by `lay`.
  private func toNewest() {
    guard !following else { return }
    following = true
    guard overflows else { return }
    withAnimation(move) { place.scrollTo(edge: .bottom) }
  }

  /// The feed or its page changed size. Only the keyboard, the box, and a bulletin added or deleted are seen to move it: a picture
  /// that arrives, or the page being opened, is simply there.
  private func lay(_ now: Laid) {
    let motion: Animation? =
      if top == nil || still || held {
        nil
      } else if now.foot != laid.foot {
        FeedRide.keyboard
      } else {
        now.count != laid.count ? move : nil
      }
    laid = now
    if following, !held, overflows { place.scrollTo(edge: .bottom) }
    guard let motion, following || !overflows else {
      top = now.foot - now.tall
      return
    }
    rides += 1
    withAnimation(motion, completionCriteria: .removed) {
      top = now.foot - now.tall
    } completion: {
      rides = max(0, rides - 1)
    }
  }

  @ViewBuilder private func rows(_ feed: Rules.PhoneBulletins) -> some View {
    if feed.state == .missing {
      note("Bulletins are not ready for this class yet.")
    } else {
      if !feed.isPageOn {
        note("Students cannot see Bulletins until the Student Page is turned on in Class Settings.")
      }
      if feed.bulletins.isEmpty {
        if feed.state == .failed {
          ContentUnavailableView(
            "Bulletins Didn’t Load", systemImage: "megaphone", description: Text("Try again in a moment."))
        } else {
          ContentUnavailableView("Nothing Posted Yet", systemImage: "megaphone")
        }
      }
      days(feed.bulletins)
    }
  }

  private func days(_ items: [Rules.PhoneBulletin]) -> some View {
    ForEach(Array(items.enumerated()), id: \.element.id) { at, item in
      VStack(alignment: .leading, spacing: 6) {
        if at == 0 || items[at - 1].day != item.day { day(item.day) }
        BulletinRow(model: model, item: item, note: model.notes[item.id], act: act).equatable()
      }
      .id(item.id)
      .transition(.opacity)
    }
  }

  private func note(_ words: String) -> some View {
    Text(words).font(.subheadline).foregroundStyle(Color.ink2).frame(maxWidth: .infinity)
  }

  private func day(_ words: String) -> some View {
    Text(words).font(.caption.weight(.medium)).foregroundStyle(Color.ink2).padding(.top, 10).padding(.bottom, 2)
      .frame(maxWidth: .infinity)
      .accessibilityAddTraits(.isHeader)
  }

  private func act(_ action: BulletinRow.Action) {
    switch action {
    case .seen(let item): model.sheet = .seen(item)
    case .edit(let item): Task { await model.edit(item.id) }
    case .delete(let item): deleting = item
    case .takeBack(let item): Task { await ask(item) }
    }
  }

  private func ask(_ item: Rules.PhoneBulletin) async {
    reached = await model.takeBackStands(item.key) == .sent
    takingBack = item
  }

  /// The words asked are true when OK is pressed: if the post moved on meanwhile, it asks again.
  private func takeBack(_ item: Rules.PhoneBulletin) async {
    let now = await model.takeBackStands(item.key)
    if (now == .sent) != reached, now != .none {
      try? await Task.sleep(for: .milliseconds(400))
      await ask(item)
    } else {
      await model.takeBack(item)
    }
  }
}

extension Binding where Value == Bool {
  /// True while there is something; false empties it.
  static func presence<T: Sendable>(_ value: Binding<T?>) -> Binding<Bool> {
    Binding(get: { value.wrappedValue != nil }, set: { if !$0 { value.wrappedValue = nil } })
  }
}
