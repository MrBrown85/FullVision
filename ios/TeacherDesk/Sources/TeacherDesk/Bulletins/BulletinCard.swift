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
      // The address is the rules', as it stands (shared/data-bulletins.ts, bulletinLinkShown). None for one not safe to open.
      if let link = bulletin.link, let url = URL(string: link.href) { LinkBox(link: link, url: url) }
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
    .background {
      RoundedRectangle(cornerRadius: Look.radius).fill(Look.surface)
        .shadow(color: .black.opacity(0.08), radius: 1.5, y: 1)
    }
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

/// The link on a bulletin: its name, the site it really goes to, and what students are asked.
private struct LinkBox: View {
  let link: Door.BulletinLink
  let url: URL
  @State private var isOver = false

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    Link(destination: url) {
      HStack(spacing: Look.space3) {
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
    .pointerStyle(.link)
    .onHover { isOver = $0 }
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
        Text(seen.notSeen.isEmpty ? seen.words : "\(seen.words) · \(Text(seen.notSeen).bold())")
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
