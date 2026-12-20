import FullVisionKit
import SwiftUI

/// The Bulletins tab (teacher-mobile/tab-bulletins.ts): the class's feed, with Post a Photo and Write a Bulletin.
struct BulletinsView: View {
  @Environment(Teacher.self) private var teacher
  @State private var model: Bulletins?

  var body: some View {
    Group {
      if let model { BulletinFeedView(model: model) } else { ProgressView() }
    }
    .onAppear { if model == nil { model = Bulletins(teacher: teacher) } }
  }
}

/// What is open over the feed.
private enum BulletinSheet: Identifiable {
  case write(BulletinDraft)
  case seen(BulletinItem)
  case photo

  var id: String {
    switch self {
    case .write(let draft): "write " + (draft.editing?.id ?? "new")
    case .seen(let item): "seen " + item.id
    case .photo: "photo"
    }
  }
}

private struct BulletinFeedView: View {
  let model: Bulletins
  @Environment(Teacher.self) private var teacher
  @Environment(\.scenePhase) private var phase
  @State private var sheet: BulletinSheet?
  @State private var deleting: BulletinItem?
  @State private var takingBack: BulletinItem?
  /// Whether the post being taken back had reached students when it was asked.
  @State private var reached = false
  /// The feed stays on the newest, at the bottom, while pictures arrive; until the teacher scrolls.
  @State private var following = true

  private var feed: BulletinFeed? { model.feed }

  var body: some View {
    ScrollViewReader { scroller in
      ScrollView {
        LazyVStack(alignment: .leading, spacing: 6) { rows }
          .padding(.horizontal, 16)
          .padding(.vertical, 12)
      }
      .showsBulletinTimes()
      .background(.white)
      .defaultScrollAnchor(.bottom)
      .onScrollGeometryChange(for: CGFloat.self, of: \.contentSize.height) { _, _ in
        if following, let last = feed?.items.last { scroller.scrollTo(last.id, anchor: .bottom) }
      }
      .onScrollPhaseChange { _, now in if now == .interacting { following = false } }
      .onChange(of: feed?.items.last?.id) { _, last in
        following = true
        if let last { scroller.scrollTo(last, anchor: .bottom) }
      }
      .safeAreaInset(edge: .top, spacing: 8) {
        if let reminder = feed?.reminder {
          PinnedBar(
            body: reminder.body,
            until: BulletinDraft.day.date(from: reminder.until).map {
              "Until " + $0.formatted(.dateTime.weekday(.wide))
            }
          ) {
            following = false
            withAnimation { scroller.scrollTo(reminder.id, anchor: .top) }
          } hide: {
            Task { await model.hideReminder(reminder.id) }
          }
          .id(reminder.id)
          .transition(.scale(scale: 0.96).combined(with: .opacity))
        }
      }
      .safeAreaInset(edge: .bottom, spacing: 0) { if feed?.offered == true { actions } }
      .refreshable { await model.refresh() }
    }
    .task(id: teacher.version) { await model.read() }
    // Read when the tab shows, then every 15 seconds while it shows.
    .task(id: "\(model.cid) \(phase == .active)") {
      guard phase == .active else { return }
      while !Task.isCancelled {
        await model.refresh()
        await model.read()
        try? await Task.sleep(for: .seconds(15))
      }
    }
    .onDisappear { model.release() }
    .sheet(item: $sheet) { which in
      switch which {
      case .write(let draft):
        BulletinWriteSheet(model: model, draft: draft, pieces: feed?.pieces ?? [], today: feed?.today ?? "")
      case .seen(let item): BulletinSeenSheet(model: model, item: item)
      case .photo: BulletinPhotoSheet(model: model)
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

  @ViewBuilder private var rows: some View {
    if feed?.state == "missing" {
      note("Bulletins are not ready for this class yet.")
    } else if let feed, feed.offered {
      if !feed.pageOn {
        note("Students cannot see Bulletins until the Student Page is turned on in Class Settings.")
      }
      if feed.items.isEmpty {
        ContentUnavailableView("Nothing Posted Yet", systemImage: "megaphone")
      }
      ForEach(Array(feed.items.enumerated()), id: \.element.id) { at, item in
        VStack(alignment: .leading, spacing: 6) {
          if at == 0 || feed.items[at - 1].day != item.day { day(item.day) }
          BulletinRow(model: model, item: item, note: model.notes[item.id], act: act)
        }
        .id(item.id)
      }
    } else {
      note("Loading Bulletins…")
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

  private var actions: some View {
    // Not a solid bar: the feed scrolls on under the buttons and the tab bar, and shows through around them. Each
    // button has its own white behind it, so no words show through a button.
    VStack(spacing: 8) {
      BigButton("Post a Photo", systemImage: "camera", prominent: true) { sheet = .photo }
        .background(.white, in: .rect(cornerRadius: 12))
      BigButton("Write a Bulletin", systemImage: "square.and.pencil") { sheet = .write(model.box()) }
        .background(.white, in: .rect(cornerRadius: 12))
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 8)
  }

  private func act(_ action: BulletinRow.Action) {
    switch action {
    case .seen(let item): sheet = .seen(item)
    case .edit(let item): sheet = .write(model.box(editing: item))
    case .delete(let item): deleting = item
    case .takeBack(let item): Task { await ask(item) }
    }
  }

  private func ask(_ item: BulletinItem) async {
    reached = await model.takeBackState(item.key) == "sent"
    takingBack = item
  }

  /// The words asked are true when OK is pressed: if the post moved on meanwhile, it asks again.
  private func takeBack(_ item: BulletinItem) async {
    let now = await model.takeBackState(item.key)
    if (now == "sent") != reached, now != "none" {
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
