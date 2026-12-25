import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The row under the cards: the Inbox or Recent Assessments, Bulletins under it, and Competencies beside them. It fills
/// the window (features/dashboard/web/MiddleRow.tsx).
struct MiddleRow: View {
  let row: RowModel
  /// How tall the page is, how wide the row, and whether the tiles are one under another.
  let windowHeight: CGFloat
  let width: CGFloat
  let isStacked: Bool
  /// The Inbox has a ring round it for a moment.
  let isRinged: Bool
  @Environment(\.accessibilityReduceMotion) private var isStill
  @Environment(\.isShowing) private var isShowing

  /// The page's own space, scrolled to its top.
  static let space = "dashboard"
  private static let sideStacked: CGFloat = 520

  @State private var top: CGFloat?

  /// Nil until the page has been laid out: a row sized for no room would be drawn in none.
  private var room: RowModel.Room? {
    guard let top, width > 200, windowHeight > 100 else { return nil }
    return RowModel.Room(windowHeight: windowHeight, top: top, width: width.rounded(.down), isStacked: isStacked)
  }

  var body: some View {
    tiles
      .frame(maxWidth: .infinity, minHeight: 420, alignment: .topLeading)
      .onGeometryChange(for: CGFloat.self) {
        $0.frame(in: .named(Self.space)).minY.rounded()
      } action: {
        top = $0
      }
      .onChange(of: room, initial: true) { row.room = room }
      .task(id: row.asked) { [asked = row.asked] in await row.read(asked) }
      .task(id: isShowing && !row.desk.isLocked) { await follow() }
      .onDisappear { Task { await row.endLook() } }
  }

  /// Asks for new bulletins until the page goes, the window can't be seen, or the class is locked.
  private func follow() async {
    let (door, classId) = (row.desk.door, row.page.classId)
    guard isShowing, !row.desk.isLocked, let ticket = try? await door.followBulletins(classId) else { return }
    while !Task.isCancelled { try? await Task.sleep(for: .seconds(3600)) }
    try? await door.leaveBulletins(ticket)
  }

  @ViewBuilder private var tiles: some View {
    if let shown = row.shown {
      let layout =
        shown.height == nil
        ? AnyLayout(VStackLayout(spacing: Look.space3)) : AnyLayout(HStackLayout(alignment: .top, spacing: Look.space3))
      layout {
        VStack(spacing: Look.space3) {
          first(shown)
          if shown.bulletinsShape != .none { BulletinsPart(row: shown, page: row.page) }
        }
        DashboardCompetenciesPart(page: row.page)
          .frame(width: shown.height == nil ? nil : shown.sideWidth)
          .frame(height: shown.height ?? Self.sideStacked)
      }
      .animation(
        row.isGliding && !isStill ? Look.easeOut(0.2) : nil, value: [shown.inboxHeight, shown.bulletinsHeight])
    }
  }

  @ViewBuilder private func first(_ shown: Rules.MiddleRow) -> some View {
    if let inbox = shown.inbox {
      InboxTile(inbox: inbox, questions: shown.questions, height: shown.inboxHeight, row: row)
        .overlay {
          if isRinged { RoundedRectangle(cornerRadius: Look.radius).stroke(Look.active, lineWidth: 3) }
        }
        .id(InboxTile.name)
    } else if let recent = shown.recent {
      RecentPart(recent: recent, height: shown.inboxHeight, page: row.page)
    }
  }
}

/// In place of the Inbox, in a class that takes no work: its latest assessments, and the next ones due.
private struct RecentPart: View {
  let recent: Rules.RecentTile
  let height: CGFloat
  let page: DashboardModel

  var body: some View {
    DashboardTile(height: height) {
      VStack(alignment: .leading, spacing: 0) {
        HStack {
          TileTitle(words: Labels.recent)
          Spacer(minLength: Look.space2)
          Way(Labels.toAssignments) { page.openAssignments() }
        }
        .frame(height: 32)
        if recent.rows.isEmpty {
          Text(Labels.noAssessments)
            .font(.system(size: Look.textMd, weight: .semibold))
            .frame(maxWidth: .infinity, minHeight: 96)
        }
        ForEach(recent.rows) { RecentLine(says: $0, weight: .semibold, page: page) }
        if !recent.comingUp.isEmpty {
          Text(Labels.comingUp)
            .font(.system(size: Look.textSm, weight: .semibold))
            .foregroundStyle(Look.text2)
            .padding(.bottom, Look.space1)
            .frame(height: 32, alignment: .bottom)
            .accessibilityAddTraits(.isHeader)
          ForEach(recent.comingUp) { RecentLine(says: $0, weight: .regular, page: page) }
        }
        Spacer(minLength: 0)
        if recent.offersSendWork {
          HStack(spacing: Look.space1) {
            Text(Labels.sendWorkHint).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
            Way(Labels.toClassSettings) { page.openSettings("student-page") }.fixedSize()
          }
          .lineLimit(2)
        }
      }
    }
  }
}

private struct RecentLine: View {
  let says: Rules.RecentRow
  let weight: Font.Weight
  let page: DashboardModel

  var body: some View {
    Button {
      page.openAssignment(says.id)
    } label: {
      HStack(spacing: Look.space3) {
        UnderlinedWords(words: says.title).font(.system(size: Look.textBase, weight: weight))
        Spacer(minLength: 0)
        Text(says.words).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).fixedSize()
      }
      .foregroundStyle(Look.text)
      .frame(height: 39)
      .contentShape(.rect)
      .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 1) }
    }
    .buttonStyle(.plain)
    .frame(height: 40)
    .pointerStyle(.link)
  }
}
