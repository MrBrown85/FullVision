import SwiftUI
import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// What the class has been told, the pinned first, then the newest (features/bulletins/web). All it says is the page
/// rules', read in one answer.
struct BulletinsPage: View {
  let desk: Desk
  let classId: Door.ClassId
  /// Nil until the class is open.
  @State private var shown: Rules.BulletinsPage?

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      ScrollView {
        if let shown {
          VStack(alignment: .leading, spacing: Look.space6) {
            BulletinsTop(page: shown, classId: classId)
            feed(shown)
          }
          .padding(Look.space5)
          .frame(maxWidth: 760)
          .frame(maxWidth: .infinity)
        }
      }
    }
    .foregroundStyle(Look.text)
    .focusedSceneValue(\.bulletins, shown)
    .spoken(shown?.state == .failed ? shown?.feed.empty?.title : nil)
    .task(id: desk.version) {
      guard !desk.isLocked, let now = try? await desk.door.rules.readBulletinsPage(classId), !Task.isCancelled else {
        return
      }
      if shown != now { shown = now }
    }
    .task(id: desk.isLocked) {
      if !desk.isLocked { try? await desk.door.followBulletins(classId) }
    }
    .onDisappear {
      // Another class's Bulletins has taken its place, and is being followed: leaving now would stop that.
      if desk.place == .page(.bulletins), desk.classId != classId { return }
      Task { try? await desk.door.leaveBulletins() }
    }
  }

  @ViewBuilder private func feed(_ page: Rules.BulletinsPage) -> some View {
    if page.state == .coming { ProgressView().frame(maxWidth: .infinity) }
    if let empty = page.feed.empty {
      ContentUnavailableView {
        Text(empty.title)
      } description: {
        Text(empty.hint)
      } actions: {
        if page.state == .failed {
          Button(Shared.tryAgain) { Task { try? await desk.door.refreshBulletins(classId) } }
        }
      }
    }
    ForEach(page.feed.sections, id: \.name) { section in
      VStack(alignment: .leading, spacing: Look.space3) {
        HStack(spacing: Look.space1) {
          if section.isPinned { Image(systemName: "pin.fill").imageScale(.small).accessibilityHidden(true) }
          Text(section.name).accessibilityAddTraits(.isHeader).accessibilityHeading(.h2)
        }
        .font(.system(size: Look.textBase, weight: .semibold))
        .padding(.horizontal, Look.space4)
        ForEach(section.cards, id: \.bulletin.id) { BulletinCard(card: $0, classId: classId) }
      }
    }
  }
}

/// The title, what keeps students from reading, and the ways to write one and to see what students see.
private struct BulletinsTop: View {
  let page: Rules.BulletinsPage
  let classId: Door.ClassId

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        Text(Labels.bulletins)
          .font(.system(size: Look.text2xl, weight: .bold))
          .accessibilityAddTraits(.isHeader)
          .accessibilityHeading(.h1)
        Spacer(minLength: 0)
        if page.canView {
          TextLink(Labels.viewAsStudent, classId.today("/bulletins"))
        }
      }
      if page.state == .here { whoCanRead }
      if page.canWrite {
        Link(Labels.write, destination: classId.today("/bulletins", ["write": "1"]))
          .buttonStyle(.borderedProminent)
          .controlSize(.large)
          .padding(.top, Look.space1)
      }
    }
  }

  @ViewBuilder private var whoCanRead: some View {
    let settings = classId.today("/dashboard", ["manage": "student-page"])
    let (withoutCard, paused) = (page.readers.withoutCard, page.readers.paused)
    HStack(alignment: .firstTextBaseline, spacing: Look.space1) {
      if !page.isPageOn {
        Text(Labels.pageOff)
        TextLink(Labels.classSettings, settings).fixedSize()
      } else {
        if !withoutCard.isEmpty { TextLink(withoutCard, settings).fixedSize() }
        if !withoutCard.isEmpty, !paused.isEmpty { Text("·").accessibilityHidden(true) }
        if !paused.isEmpty { Text(paused) }
      }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text2)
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

extension Rules.BulletinsPage {
  /// A server with no bulletins takes none.
  var canWrite: Bool { state != .missing }
  var canView: Bool { state == .here && isPageOn && hasStudents }
}

extension Door.ClassId {
  /// A page of today's FullVision at this class, which does what this page can't yet.
  func today(_ path: String, _ asks: KeyValuePairs<String, String> = [:]) -> URL {
    let course = URLQueryItem(name: "course", value: rawValue)
    return Today.at(path, [course] + asks.map { URLQueryItem(name: $0.key, value: $0.value) })
  }
}

extension FocusedValues {
  /// The Bulletins page, while it is on screen.
  @Entry var bulletins: Rules.BulletinsPage?
}
