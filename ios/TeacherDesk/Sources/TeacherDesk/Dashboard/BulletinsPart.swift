import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The class's bulletins, as pinned notes where there is room for them, else as rows. One strip with nothing posted
/// (features/dashboard/web/BulletinsTile.tsx).
struct BulletinsPart: View {
  let row: Rules.MiddleRow
  let page: DashboardModel

  private var tile: Rules.BulletinsTile { row.bulletins }
  private var isNotes: Bool { row.bulletinsShape == .notes }
  private var shown: [Rules.BulletinNote] { Array(tile.notes.prefix(Int(row.notes.shown))) }
  /// Across the inside of the tile.
  private var across: CGFloat { row.leftWidth - 2 * Look.space5 }

  var body: some View {
    let sides = row.bulletinsShape == .strip ? 0 : Look.space4
    DashboardTile(
      height: row.bulletinsHeight,
      padding: EdgeInsets(top: sides, leading: Look.space5, bottom: sides, trailing: Look.space5)
    ) {
      if row.bulletinsShape == .strip {
        strip.frame(maxHeight: .infinity)
      } else {
        VStack(alignment: .leading, spacing: isNotes ? Look.space3 : Look.space2) {
          head.frame(height: isNotes ? 24 : 32)
          if isNotes { notes } else { BulletinRows(notes: shown, across: across, page: page) }
        }
      }
    }
    .accessibilityLabel(Labels.bulletins)
  }

  private var strip: some View {
    HStack(spacing: Look.space3) {
      TileTitle(words: Labels.bulletins)
      if tile.state == .off {
        Text(Labels.pageOff).font(.system(size: Look.textBase)).foregroundStyle(Look.text2).lineLimit(1)
          .help(Labels.pageOff)
        Way(Labels.toClassSettings) { page.openSettings("student-page") }.fixedSize()
      } else {
        Text(Labels.nothingPosted).font(.system(size: Look.textBase)).foregroundStyle(Look.text2).lineLimit(1)
      }
      Spacer(minLength: 0)
      Button(Labels.writeBulletin) { page.openBulletins(.write) }.fixedSize()
      Way(Labels.openBulletins) { page.openBulletins() }.fixedSize()
    }
  }

  private var head: some View {
    HStack(spacing: Look.space3) {
      TileTitle(words: Labels.bulletins)
      if row.notes.more > 0 {
        Text("+ \(Int(row.notes.more)) More").font(.system(size: Look.textSm)).foregroundStyle(Look.text2).fixedSize()
      }
      if isNotes ? tile.needsLook : across > 560 || tile.needsLook {
        Text(tile.reach).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).lineLimit(1)
      }
      Spacer(minLength: 0)
      HStack(spacing: 14) {
        if !isNotes { Way(Labels.writeBulletin) { page.openBulletins(.write) } }
        Way(Labels.openBulletins) { page.openBulletins() }
      }
      .fixedSize()
    }
  }

  /// Paper pinned up in columns, then a blank sheet to write on while there is a place for it.
  private var notes: some View {
    let columns = Int(row.notes.columns)
    let isStacked = row.height == nil
    return NotesLayout(
      columns: columns, count: shown.count, isStacked: isStacked, usual: row.noteHeight, most: row.noteMost
    ) {
      ForEach(Array(shown.enumerated()), id: \.element.id) { index, note in
        BulletinPaper(note: note, tilt: [-1, 0.8, -0.4][min(index, 2)], page: page)
      }
      if isStacked || shown.count < columns { BlankPaper { page.openBulletins(.write) } }
    }
    // Room for their pins.
    .padding(.top, Look.space2)
  }
}

/// The notes share one height: the usual, or as much more as the longest message needs, up to the tile's room. Where the
/// tiles are one under another, each has its own, and a slim blank one is always there.
private struct NotesLayout: Layout {
  private static let gap: CGFloat = 16
  private static let widest: CGFloat = 420
  let columns: Int
  let count: Int
  let isStacked: Bool
  let usual: CGFloat
  let most: CGFloat

  private func widths(_ papers: Subviews, across: CGFloat) -> [CGFloat] {
    if isStacked {
      let slim = columns == 2 ? 0.5 : 0.42
      let each = (across - Self.gap * CGFloat(columns)) / (CGFloat(columns) + slim)
      return papers.indices.map { $0 < count ? each : each * slim }
    }
    let parts = min(columns, count + 1)
    let shared = (across - CGFloat(parts - 1) * Self.gap) / CGFloat(parts)
    return papers.map { _ in papers.count > count ? min(Self.widest, shared) : shared }
  }

  private func heights(_ papers: Subviews, _ widths: [CGFloat]) -> [CGFloat] {
    let own = zip(papers, widths).map { $0.sizeThatFits(ProposedViewSize(width: $1, height: nil)).height }
    if isStacked { return own.map { min(most, $0) } }
    let longest = (own.max() ?? 0) / 4
    return own.map { _ in min(most, max(usual, longest.rounded(.up) * 4)) }
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions(by: CGSize(width: 600, height: 0)).width
    return CGSize(width: width, height: heights(subviews, widths(subviews, across: width)).max() ?? 0)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    let widths = widths(subviews, across: bounds.width)
    var left = bounds.minX
    for (paper, size) in zip(subviews, zip(widths, heights(subviews, widths))) {
      paper.place(at: CGPoint(x: left, y: bounds.minY), proposal: ProposedViewSize(width: size.0, height: size.1))
      left += size.0 + Self.gap
    }
  }
}

/// Whole rows, two lines of words each. Short of room the kind goes first, then the time, and never who has seen it.
private struct BulletinRows: View {
  let notes: [Rules.BulletinNote]
  let across: CGFloat
  let page: DashboardModel

  var body: some View {
    VStack(spacing: 0) {
      ForEach(notes) { note in
        HStack(spacing: Look.space3) {
          if across > 560 { BulletinKind(note: note).frame(width: 116, alignment: .leading) }
          Button {
            page.openBulletins(.open(note.id))
          } label: {
            UnderlinedWords(words: note.words, lines: 2).multilineTextAlignment(.leading)
          }
          .buttonStyle(.plain)
          .font(.system(size: Look.textBase))
          .foregroundStyle(Look.text)
          .pointerStyle(.link)
          .accessibilityLabel(note.spoken)
          Spacer(minLength: 0)
          if across > 430 {
            Text(note.time)
              .fontWeight(note.isNew ? .bold : .regular)
              .foregroundStyle(note.isNew ? Look.text : Look.text2)
              .fixedSize()
          }
          SeenBy(note: note, page: page, ink: Look.link, size: Look.textSm)
            .frame(minWidth: 108, alignment: .trailing)
        }
        .font(.system(size: Look.textSm))
        .frame(maxHeight: .infinity)
        .overlay(alignment: .top) { if note.id != notes.first?.id { Look.dividerSubtle.frame(height: 1) } }
      }
    }
  }
}

/// "Reminder", with a pin.
private struct BulletinKind: View {
  let note: Rules.BulletinNote
  var isOnPaper = false

  var body: some View {
    HStack(spacing: Look.space1) {
      if note.isReminder { Image(systemName: "pin.fill").font(.system(size: 9)) }
      Text(isOnPaper && !note.until.isEmpty ? "\(note.kind) · \(note.until)" : note.kind)
    }
    .font(.system(size: Look.textXs, weight: .semibold))
    .lineLimit(1)
    .foregroundStyle(isOnPaper ? Look.obsNoteOn : note.isReminder ? Look.noticeText : Look.text2)
    .padding(.horizontal, 6)
    .padding(.vertical, 1)
    .background(
      isOnPaper ? Look.obsNoteOn.opacity(0.08) : note.isReminder ? Look.noticeBg : Look.dividerSubtle,
      in: .rect(cornerRadius: 6)
    )
    .overlay { if note.isNew { RoundedRectangle(cornerRadius: 6).strokeBorder(Look.link) } }
  }
}

/// Who has seen it, which opens the list of them. One not posted yet only says why.
private struct SeenBy: View {
  let note: Rules.BulletinNote
  let page: DashboardModel
  let ink: Color
  let size: CGFloat

  var body: some View {
    Group {
      if note.isPosted {
        Button {
          page.openBulletins(.seen(note.id))
        } label: {
          UnderlinedWords(words: note.seen).frame(minHeight: 24)
        }
        .buttonStyle(.plain)
        .foregroundStyle(ink)
        .pointerStyle(.link)
      } else {
        Text(note.seen)
      }
    }
    .font(.system(size: size, weight: .semibold))
    .monospacedDigit()
    .fixedSize()
  }
}

/// Light paper with dark words, in dark mode too, pinned a little askew. It straightens under the pointer.
private struct BulletinPaper: View {
  let note: Rules.BulletinNote
  let tilt: Double
  let page: DashboardModel
  @State private var photo: NSImage?
  @State private var isOver = false
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    let quiet = Look.obsNoteOn.mix(with: Look.onFill, by: 0.25, in: .device)
    VStack(alignment: .leading, spacing: Look.space2) {
      if note.isReminder { BulletinKind(note: note, isOnPaper: true) }
      Button {
        page.openBulletins(.open(note.id))
      } label: {
        words
      }
      .buttonStyle(.plain)
      .pointerStyle(.link)
      .accessibilityLabel(note.spoken)
      .frame(maxHeight: .infinity, alignment: note.isReminder ? .top : .center)
      HStack(spacing: Look.space2) {
        SeenBy(
          note: note, page: page,
          ink: Look.activeFill.mix(with: Look.obsNoteOn, by: 0.2, in: .device), size: Look.textXs)
        Spacer(minLength: 0)
        Text(note.time)
          .fontWeight(note.isNew ? .bold : .regular)
          .foregroundStyle(note.isNew ? Look.obsNoteOn : quiet)
      }
      .font(.system(size: Look.textXs))
      .foregroundStyle(quiet)
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Look.onFill.mix(with: Look.obsNote, by: note.isReminder ? 0.38 : 0.03, in: .device), in: paper)
    .modifier(Pinned(isOver: isOver, tilt: tilt, isStill: isStill))
    .overlay(alignment: .top) {
      Circle().fill(Look.score1).frame(width: 10, height: 10).shadow(color: .black.opacity(0.25), radius: 2, y: 1)
        .offset(y: -4)
        .accessibilityHidden(true)
    }
    .onHover { isOver = $0 }
    .task(id: note.isPhoto) { if note.isPhoto { photo = await fetch() } }
  }

  private var paper: RoundedRectangle { RoundedRectangle(cornerRadius: 3) }

  @ViewBuilder private var words: some View {
    if let photo {
      Color.clear.frame(minHeight: 64)
        .overlay { Image(nsImage: photo).resizable().scaledToFill() }
        .clipShape(.rect(cornerRadius: 2))
        .contentShape(.rect)
    } else {
      Text(note.words)
        .font(.system(size: Look.textBase))
        .lineSpacing(3)
        .foregroundStyle(Look.obsNoteOn)
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  private func fetch() async -> NSImage? {
    let door = page.desk.door
    guard let address = try? await door.openBulletinPhoto(page.classId, id: note.id) else { return nil }
    let data = door.take(address)
    try? await door.letGo(address)
    return data.flatMap { NSImage(data: $0) }
  }
}

/// A blank blue sheet to write on. It is solid: dashed means a place to drop files.
private struct BlankPaper: View {
  let write: () -> Void
  @State private var isOver = false
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    Button(action: write) {
      VStack(spacing: 6) {
        Text(verbatim: "+").font(.system(size: Look.text2xl))
        Text(Labels.writeBulletin).font(.system(size: Look.textMd, weight: .semibold))
      }
      .multilineTextAlignment(.center)
      .foregroundStyle(Look.link)
      .padding(Look.space2)
      .frame(maxWidth: .infinity, minHeight: 72, maxHeight: .infinity)
      .background(
        Look.surface.mix(with: Look.active, by: 0.07, in: .device), in: RoundedRectangle(cornerRadius: 3)
      )
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .modifier(Pinned(isOver: isOver, tilt: 0.5, isStill: isStill))
    .onHover { isOver = $0 }
    .accessibilityLabel(Labels.writeBulletin)
  }
}

/// Paper a little askew, which straightens and lifts under the pointer.
private struct Pinned: ViewModifier {
  let isOver: Bool
  let tilt: Double
  let isStill: Bool

  func body(content: Content) -> some View {
    content
      .shadow(color: .black.opacity(isOver ? 0.18 : 0.12), radius: isOver ? 8 : 4, y: isOver ? 4 : 2)
      .rotationEffect(.degrees(isOver ? 0 : tilt))
      .offset(y: isOver ? -2 : 0)
      .animation(isStill ? nil : .easeOut(duration: 0.15), value: isOver)
  }
}
