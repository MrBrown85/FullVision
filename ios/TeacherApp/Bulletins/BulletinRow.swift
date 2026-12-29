import FullVisionKit
import SwiftUI
import TeacherKit

/// One bulletin as the shared bubble, the teacher's own, with who has seen it and the menu under it
/// (teacher-mobile/bulletins-bubbles.ts).
struct BulletinRow: View, Equatable {
  enum Action {
    case seen(Rules.PhoneBulletin)
    case edit(Rules.PhoneBulletin)
    case delete(Rules.PhoneBulletin)
    case takeBack(Rules.PhoneBulletin)
  }

  let model: Bulletins
  let item: Rules.PhoneBulletin
  let note: String?
  let act: (Action) -> Void

  /// The feed is drawn again at every read, with nothing new in most of them. A row drawn again while its menu is open
  /// draws the menu again too, and a tap on it then is lost.
  nonisolated static func == (old: BulletinRow, new: BulletinRow) -> Bool {
    old.model === new.model && old.item == new.item && old.note == new.note
  }

  var body: some View {
    // The teacher's own, so blue on the right as in Messages; who has seen it sits under it, where Messages says Read.
    VStack(alignment: .trailing, spacing: 0) {
      BulletinBubble(content, pages: model.pages, mine: true, held: { AnyView(held) })
      under.padding(.trailing, 2)
      if let note { Text(note).font(.footnote).foregroundStyle(Color.missing).padding(.trailing, 6) }
    }
    .bulletinTime(content.time)
  }

  private var content: BulletinContent {
    BulletinContent(
      isReminder: item.isReminder, words: item.words, until: item.until.isEmpty ? nil : item.until,
      link: item.link.flatMap { BulletinLink(title: $0.name, address: $0.href) },
      files: item.files.map {
        BulletinAttachment(id: $0.id.rawValue, isPhoto: $0.isPhoto, title: $0.name, pageCount: Int($0.pages))
      },
      time: item.time)
  }

  @ViewBuilder private var under: some View {
    HStack(spacing: 4) {
      if item.stands != .posted {
        Text(item.problem).font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
        if item.canTakeBack {
          Button("Take It Back") { act(.takeBack(item)) }.font(.footnote.weight(.semibold)).frame(minHeight: 44)
        }
        if item.stands == .stalled { more }
      } else {
        seen
        more
      }
    }
  }

  /// "8 Not Seen" or "All Seen" is all it shows; the full count is read out.
  private var seen: some View {
    Button {
      act(.seen(item))
    } label: {
      Group {
        if item.isSeenByAll { Label(item.seen, systemImage: "checkmark") } else { Text(item.seen) }
      }
      .font(.footnote.weight(.semibold))
      .frame(minHeight: 44)
    }
    .accessibilityLabel(item.spokenSeen)
    .accessibilityHint("Shows who has seen it")
  }

  /// Held down, as a message in Messages is: Copy, and what the ⋯ has.
  @ViewBuilder private var held: some View {
    if !item.share.isEmpty {
      Button("Copy", systemImage: "doc.on.doc") { UIPasteboard.general.string = item.share }
    }
    if item.stands != .waiting {
      choices
    } else if item.canTakeBack {
      Button("Take It Back", systemImage: "arrow.uturn.backward", role: .destructive) { act(.takeBack(item)) }
    }
  }

  @ViewBuilder private var choices: some View {
    if item.stands == .posted { Button("Edit", systemImage: "pencil") { act(.edit(item)) } }
    if item.isReminder, item.stands == .posted {
      Button(item.isPinned ? "Unpin" : "Pin", systemImage: item.isPinned ? "pin.slash" : "pin") {
        Task { await model.pin(item, on: !item.isPinned) }
      }
      if !item.share.isEmpty {
        ShareLink(item: item.share, subject: Text("Reminder")) {
          Label("Share", systemImage: "square.and.arrow.up")
        }
      }
    }
    Divider()
    Button("Delete This Bulletin", systemImage: "trash", role: .destructive) { act(.delete(item)) }
  }

  private var more: some View {
    Menu {
      choices
    } label: {
      Image(systemName: "ellipsis").frame(width: 44, height: 44).contentShape(.rect)
    }
    .accessibilityLabel("Edit or Delete This Bulletin, \(item.name)")
  }
}
