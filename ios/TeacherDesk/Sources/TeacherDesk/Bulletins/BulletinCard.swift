import SwiftUI
import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// One bulletin: what it says, and what came of it.
struct BulletinCard: View {
  let card: Rules.BulletinShown
  let classId: Door.ClassId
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
      ForEach(Array(card.files.enumerated()), id: \.offset) { _, file in
        Link(destination: classId.today("/bulletins", ["open": bulletin.id.rawValue])) {
          Text(
            """
            \(Text(file.name).font(.system(size: Look.textBase, weight: .semibold)).foregroundStyle(Look.link)) \
            \(Text(file.pages).font(.system(size: Look.textSm)).foregroundStyle(Look.text2))
            """)
        }
        .pointerStyle(.link)
        .help(Labels.openFile)
      }
      Look.dividerMedium.frame(height: 1)
      BulletinFoot(card: card, classId: classId)
    }
    .padding(Look.space4)
    .modifier(Paper())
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
  /// leaves those as they are and Swift does not take them. Nil when Swift would write it another way or go to another
  /// site, and then it is shown and can't be pressed.
  var opens: URL? {
    guard let start = href.range(of: "://")?.upperBound, let end = href[start...].firstIndex(of: "/") else {
      return nil
    }
    let coded = [("|", "%7C"), ("[", "%5B"), ("]", "%5D")]
    let rest = coded.reduce(String(href[end...])) { $0.replacing($1.0, with: $1.1) }
    let address = String(href[..<end]) + rest
    guard let url = URL(string: address, encodingInvalidCharacters: false), url.absoluteString == address,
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
      Link(destination: url) { box }.pointerStyle(.link).onHover { isOver = $0 }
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

/// Who has seen it, the reactions and the linked work, or why no student has it. On more lines when one won't hold it.
private struct BulletinFoot: View {
  let card: Rules.BulletinShown
  let classId: Door.ClassId
  private var bulletin: Door.Bulletin { card.bulletin }

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 14) {
        came
        work
        Spacer(minLength: 0)
        change
      }
      VStack(alignment: .leading, spacing: Look.space2) {
        HStack(spacing: 14) { came }
        work
        change
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
  }

  @ViewBuilder private var came: some View {
    if !card.problem.isEmpty {
      Text(card.problem).foregroundStyle(bulletin.state == .stalled ? Look.danger : Look.text2)
    }
    if let seen = bulletin.seen {
      VStack(alignment: .leading, spacing: 5) {
        if seen.notSeen.isEmpty {
          Text(seen.words)
        } else {
          Text("\(seen.words) · \(Text(seen.notSeen).bold())")
        }
        SeenBar(percent: seen.percent)
      }
      .fixedSize()
    }
    if !bulletin.reactions.isEmpty { Text(bulletin.reactions) }
  }

  @ViewBuilder private var work: some View {
    if let work = bulletin.work {
      HStack(alignment: .firstTextBaseline, spacing: Look.space1) {
        Text(Labels.linkedTo).fixedSize()
        TextLink(work.title, classId.today("/assignments", ["open": work.id.rawValue]))
      }
    }
  }

  @ViewBuilder private var change: some View {
    let id = bulletin.id.rawValue
    switch bulletin.state {
    case .posted: TextLink(Labels.change, classId.today("/bulletins", ["seen": id])).fontWeight(.medium)
    case .stalled: TextLink(Labels.delete, classId.today("/bulletins", ["open": id])).fontWeight(.medium)
    case .waiting: EmptyView()
    }
  }
}

/// The share who have seen it. The words over it say the same.
private struct SeenBar: View {
  let percent: Double

  var body: some View {
    GeometryReader { room in
      Look.link.frame(width: room.size.width * percent / 100)
    }
    .frame(minWidth: 140)
    .frame(height: 4)
    .background(Look.dividerMedium)
    .clipShape(.capsule)
    .accessibilityHidden(true)
  }
}
