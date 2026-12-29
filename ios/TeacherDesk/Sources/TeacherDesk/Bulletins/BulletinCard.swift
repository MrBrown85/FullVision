import SwiftUI
import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// One bulletin: what it says, and what came of it.
struct BulletinCard: View {
  let card: Rules.BulletinShown
  let model: BulletinsModel
  @FocusState private var isHere: Bool
  private var bulletin: Door.Bulletin { card.bulletin }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack {
        kind
        Spacer(minLength: 0)
        Text(card.time).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      if !bulletin.words.isEmpty {
        Text(bulletin.words)
          .font(.system(size: Look.textMd))
          .lineSpacing(4)
          .fixedSize(horizontal: false, vertical: true)
          .textSelection(.enabled)
      }
      if let link = bulletin.link { LinkBox(link: link) }
      ForEach(card.files) { BulletinFile(card: card, file: $0, model: model) }
      Look.dividerMedium.frame(height: 1)
      BulletinFoot(card: card, model: model)
      if let problem = model.problems[bulletin.id] {
        Text(problem).font(.system(size: Look.textSm)).foregroundStyle(Look.danger)
      }
      if model.seenOpen.contains(bulletin.id), bulletin.seen != nil { BulletinSeen(bulletin: bulletin, model: model) }
    }
    .padding(Look.space3)
    .modifier(Paper())
    .overlay {
      if model.arrived == bulletin.id {
        RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.active, lineWidth: 2)
      }
    }
    .contextMenu { BulletinMenuLines(card: card, model: model) }
    // On the card, which is there before the problem is.
    .spoken(model.problems[bulletin.id])
    // The keyboard goes to the one a link led to.
    .focusable(model.arrived == bulletin.id || isHere)
    .focused($isHere)
    .focusEffectDisabled()
    .onChange(of: model.arrived, initial: true) { if model.arrived == bulletin.id { isHere = true } }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("\(card.label), \(card.time)")
  }

  private var kind: some View {
    let isReminder = bulletin.kind == .reminder
    return Text(card.label)
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(isReminder ? Look.noticeText : Look.text2)
      .padding(.horizontal, 9)
      .padding(.vertical, 2)
      .background(isReminder ? Look.noticeBg : Look.segTrack, in: .capsule)
  }
}

extension Door.BulletinLink {
  /// The address to open: the rules' own, letter for letter, once `|`, `[` and `]` after the site are in code. A browser
  /// leaves those as they are and Swift does not take them. Nil when Swift's address isn't that one, and then the link is
  /// shown and can't be pressed.
  var opens: URL? {
    guard let start = href.range(of: "://")?.upperBound, let end = href[start...].firstIndex(of: "/") else {
      return nil
    }
    let coded = [("|", "%7C"), ("[", "%5B"), ("]", "%5D")]
    let rest = coded.reduce(String(href[end...])) { $0.replacing($1.0, with: $1.1) }
    let address = String(href[..<end]) + rest
    // Some Macs read a site in brackets as the site itself.
    guard !href[..<end].contains("["), let url = URL(string: address, encodingInvalidCharacters: false),
      url.absoluteString == address,
      ["http", "https"].contains(url.scheme), url.user == nil, url.password == nil,
      let host = url.host(percentEncoded: true), site == host.trimmingPrefix("www.")
    else { return nil }
    return url
  }
}

/// The link on a bulletin: its name, the site it goes to, and what students are asked.
private struct LinkBox: View {
  let link: Door.BulletinLink
  @State private var isOver = false

  var body: some View {
    if let url = link.opens {
      Link(destination: url) { box }.buttonStyle(.bare).pointerStyle(.link).onHover { isOver = $0 }
    } else {
      box
    }
  }

  private var box: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    return HStack(spacing: Look.space3) {
      Image(systemName: "link").foregroundStyle(Look.text2).accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(link.name).font(.system(size: Look.textMd)).foregroundStyle(Look.text)
        Group {
          Text(link.site)
          Text(Labels.linkAsks)
        }
        .font(.system(size: Look.textXs))
        .foregroundStyle(Look.text2)
      }
      .multilineTextAlignment(.leading)
      Spacer(minLength: 0)
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .background(isOver ? Look.overlayHover : .clear, in: shape)
    .overlay { shape.strokeBorder(Look.border) }
    .contentShape([.interaction, .focusEffect], shape)
  }
}

/// Who has seen it, the reactions and the linked work, or why no student has it. Then its menu. On more lines when one won't
/// hold it.
private struct BulletinFoot: View {
  let card: Rules.BulletinShown
  let model: BulletinsModel
  private var bulletin: Door.Bulletin { card.bulletin }

  var body: some View {
    HStack(spacing: 14) {
      Wrapping(across: 14, down: Look.space2) {
        if !card.problem.isEmpty {
          Text(card.problem).foregroundStyle(bulletin.state == .stalled ? Look.danger : Look.text2)
        }
        if !bulletin.takeBackKey.isEmpty {
          Button(Labels.takeBack) { model.takeBack(bulletin) }.buttonStyle(.bare).foregroundStyle(Look.link)
        }
        if let seen = bulletin.seen { seenButton(seen) }
        if !bulletin.reactions.isEmpty { Text(bulletin.reactions) }
        if let work = bulletin.work {
          HStack(alignment: .firstTextBaseline, spacing: Look.space1) {
            Text(Labels.linkedTo)
            Button(work.title) { model.openWork(work.id) }
              .buttonStyle(.bare).foregroundStyle(Look.link).pointerStyle(.link)
          }
        }
      }
      Spacer(minLength: 0)
      if card.menu.canDelete { BulletinMenu(card: card, model: model) }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
  }

  private func seenButton(_ seen: Door.BulletinSeen) -> some View {
    let isOpen = model.seenOpen.contains(bulletin.id)
    let words = seen.notSeen.isEmpty ? seen.words : "\(seen.words) · \(seen.notSeen)"
    return VStack(alignment: .leading, spacing: 5) {
      (seen.notSeen.isEmpty ? Text(seen.words) : Text("\(seen.words) · \(Text(seen.notSeen).bold())"))
        .foregroundStyle(Look.link)
      SeenBar(percent: seen.percent)
    }
    .fixedSize()
    .accessibilityHidden(true)
    .overlay { FoldButton(name: words, isOpen: isOpen) { model.toggleSeen(bulletin.id) } }
  }
}

/// ⋯ on a bulletin. Share opens the Mac's own share menu.
private struct BulletinMenu: View {
  let card: Rules.BulletinShown
  let model: BulletinsModel

  var body: some View {
    HouseMenu {
      BulletinMenuLines(card: card, model: model)
    } label: {
      Image(systemName: "ellipsis")
    }
    .redLines(Labels.delete)
    .menuKind(.more)
    .menuIndicator(.hidden)
    .fixedSize()
    .help(Labels.more)
    .accessibilityLabel(Labels.more)
  }
}

/// The same lines from ⋯ and from a right-click.
private struct BulletinMenuLines: View {
  let card: Rules.BulletinShown
  let model: BulletinsModel

  var body: some View {
    let (menu, bulletin) = (card.menu, card.bulletin)
    if menu.canEdit { Button(Labels.edit) { model.edit(bulletin.id) } }
    if !menu.share.isEmpty { ShareLink(item: menu.share) { Text(Labels.share) } }
    if menu.canPin { Button(bulletin.isPinned ? Labels.unpin : Labels.pin) { model.pin(bulletin) } }
    if menu.canDelete {
      Divider()
      Button(Labels.delete, role: .destructive) { model.deleting = card }
    }
  }
}
