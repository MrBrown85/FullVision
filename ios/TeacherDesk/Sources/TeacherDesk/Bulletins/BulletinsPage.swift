import SwiftUI
import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// What the class has been told, the pinned first, then the newest, under the box to tell it more (features/bulletins/web).
struct BulletinsPage: View {
  let desk: Desk
  @State private var model: BulletinsModel
  @State private var size = CGSize.zero
  @Environment(\.isShowing) private var isShowing
  @Environment(\.accessibilityReduceMotion) private var isStill

  init(desk: Desk, classId: Door.ClassId) {
    self.desk = desk
    _model = State(initialValue: BulletinsModel(desk, classId))
  }

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      ScrollViewReader { at in
        ScrollView {
          if let shown = model.shown {
            VStack(alignment: .leading, spacing: Look.space6) {
              VStack(alignment: .leading, spacing: Look.space3) {
                BulletinsTop(page: shown, model: model)
                if model.canWrite { BulletinBox(model: model).id(Self.top) }
              }
              feed(shown)
            }
            .padding(Look.space5)
            .frame(maxWidth: 680 + 2 * Look.space5)
            .frame(maxWidth: .infinity)
            // Those it opened with don't glide in.
            .animation(model.isSettled ? .easeOut(duration: Look.durationNormal) : nil, value: shown.feed)
          }
        }
        .onChange(of: model.arrived) {
          if let id = model.arrived { at.scrollTo(id, anchor: .top) }
        }
        .onChange(of: model.wordsTurns) { at.scrollTo(Self.top, anchor: .top) }
      }
    }
    .foregroundStyle(Look.text)
    .reads(desk.version) { try await model.read() }
    .onChange(of: desk.bulletinAsked) { model.answer() }
    .focusedSceneValue(model)
    .onDisappear { model.left() }
    .task(id: isShowing && !desk.isLocked) {
      guard isShowing, !desk.isLocked, let ticket = try? await desk.door.followBulletins(model.classId) else { return }
      // Until the page goes, the window can't be seen, or the class is locked.
      while !Task.isCancelled { try? await Task.sleep(for: .seconds(3600)) }
      try? await desk.door.leaveBulletins(ticket)
    }
    .overlay(alignment: .bottom) {
      if model.box?.canUndo == true {
        // What it says beside Undo waits on the owner.
        UndoMessage(words: "") { model.undoCancel() }
          .task {
            try? await Task.sleep(for: .seconds(10))
            if !Task.isCancelled { model.forgetCancelled() }
          }
      }
    }
    .spoken(model.box?.canUndo == true ? Shared.undo : nil)
    .modifier(BulletinQuestions(model: model))
    .sheet(item: $model.picture) { PictureSheet(picture: $0) }
    .sheet(item: $model.previewing) { StudentPreviewSheet(preview: $0, room: size) }
    .onGeometryChange(for: CGSize.self) {
      $0.size
    } action: {
      size = $0
    }
  }

  private static let top = "box"

  @ViewBuilder private func feed(_ page: Rules.BulletinsPage) -> some View {
    if page.state == .coming { ProgressView().frame(maxWidth: .infinity) }
    if let empty = page.feed.empty {
      let again = { _ = Task { try? await desk.door.refreshBulletins(model.classId) } }
      NothingToShow(title: empty.title, hint: empty.hint, tryAgain: page.state == .failed ? again : nil)
    }
    ForEach(page.feed.sections, id: \.name) { section in
      VStack(alignment: .leading, spacing: Look.space3) {
        HStack(spacing: Look.space1) {
          if section.isPinned { Image(systemName: "pin.fill").imageScale(.small).accessibilityHidden(true) }
          Text(section.name).accessibilityAddTraits(.isHeader).accessibilityHeading(.h2)
        }
        .font(.system(size: Look.textBase, weight: .semibold))
        .padding(.horizontal, Look.space3)
        // By its key, which stays when it is sent.
        ForEach(section.cards, id: \.bulletin.key) { card in
          BulletinCard(card: card, model: model)
            .id(card.bulletin.id)
            // A new one glides in, or under Reduce Motion fades in place.
            .transition(isStill ? .opacity : .offset(y: -14).combined(with: .opacity))
        }
      }
    }
  }
}

/// What is asked before a bulletin is deleted, and before one that came back takes the place of what is in the box.
private struct BulletinQuestions: ViewModifier {
  let model: BulletinsModel

  func body(content: Content) -> some View {
    content
      .alert(
        Labels.deleteTitle,
        isPresented: Binding {
          model.deleting != nil
        } set: {
          if !$0 { model.deleting = nil }
        }, presenting: model.deleting
      ) { card in
        Button(Labels.delete, role: .destructive) { model.delete(card.bulletin.id) }
        Button(Labels.keepIt, role: .cancel) {}
      } message: {
        Text($0.deletes)
      }
      .alert(
        Labels.putBackAsk,
        isPresented: Binding {
          model.puttingBack != nil
        } set: {
          if !$0 { model.puttingBack = nil }
        }, presenting: model.puttingBack
      ) { back in
        Button(Labels.putBackYes) { model.putBack(back.key) }
        Button(Labels.putBackNo, role: .cancel) {}
      } message: { _ in
        Text(Labels.putBackWhy)
      }
  }
}

/// The title, what keeps students from reading, and the way to see what students see.
private struct BulletinsTop: View {
  let page: Rules.BulletinsPage
  let model: BulletinsModel

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        Text(Labels.bulletins)
          .font(.system(size: Look.text2xl, weight: .bold))
          .accessibilityAddTraits(.isHeader)
          .accessibilityHeading(.h1)
        Spacer(minLength: 0)
        if page.mayViewAsStudent {
          Button(Labels.viewAsStudent) { model.preview() }
            .buttonStyle(.plain)
            .foregroundStyle(Look.link)
            .pointerStyle(.link)
        }
      }
      if page.state == .here { whoCanRead }
    }
  }

  @ViewBuilder private var whoCanRead: some View {
    let (withoutCard, paused) = (page.readers.withoutCard, page.readers.paused)
    HStack(alignment: .firstTextBaseline, spacing: Look.space1) {
      if !page.isPageOn {
        Text(Labels.pageOff)
        StudentPageSettings(words: Labels.classSettings, classId: model.classId)
      } else {
        if !withoutCard.isEmpty { StudentPageSettings(words: withoutCard, classId: model.classId) }
        if !withoutCard.isEmpty, !paused.isEmpty { Text("·").accessibilityHidden(true) }
        if !paused.isEmpty { Text(paused) }
      }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text2)
  }
}

/// Opens Class Settings at Student Page.
struct StudentPageSettings: View {
  let words: String
  let classId: Door.ClassId
  @Environment(Desk.self) private var desk

  var body: some View {
    Button(words) { desk.place = .classSettings(classId, tab: "student-page") }
      .buttonStyle(.plain)
      .foregroundStyle(Look.link)
      .pointerStyle(.link)
      .fixedSize()
  }
}

/// A link among words.
struct TextLink: View {
  let words: String
  let url: URL

  init(_ words: String, _ url: URL) { (self.words, self.url) = (words, url) }

  var body: some View {
    Link(words, destination: url).foregroundStyle(Look.link).pointerStyle(.link)
  }
}

extension Door.ClassId {
  /// A page of today's FullVision at this class, which does what this page can't yet.
  func today(_ path: String, _ asks: KeyValuePairs<String, String> = [:]) -> URL {
    let course = URLQueryItem(name: "course", value: rawValue)
    return Today.at(path, [course] + asks.map { URLQueryItem(name: $0.key, value: $0.value) })
  }
}
