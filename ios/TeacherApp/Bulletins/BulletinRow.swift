import FullVisionKit
import SwiftUI

/// One bulletin as the shared bubble, the teacher's own, with who has seen it and the menu under it
/// (teacher-mobile/bulletins-bubbles.ts).
struct BulletinRow: View, Equatable {
  enum Action {
    case seen(BulletinItem)
    case edit(BulletinItem)
    case delete(BulletinItem)
    case takeBack(BulletinItem)
  }

  let model: Bulletins
  let item: BulletinItem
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
      isReminder: item.isReminder, words: item.body, until: item.untilText.isEmpty ? nil : item.untilText,
      link: BulletinLink(title: item.linkTitle, address: item.linkURL),
      files: item.files.filter(\.ready).map {
        BulletinAttachment(id: $0.id, isPhoto: $0.isPhoto, title: $0.title, pageCount: $0.pages)
      },
      time: Self.time(item.at) + (item.edited ? " · Edited" : ""))
  }

  static func time(_ iso: String) -> String {
    let date =
      (try? Date(iso, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
      ?? (try? Date(iso, strategy: .iso8601))
    return date?.formatted(date: .omitted, time: .shortened) ?? ""
  }

  @ViewBuilder private var under: some View {
    HStack(spacing: 4) {
      if item.waiting {
        Text("Not Sent Yet").font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
        if item.canTakeBack {
          Button("Take It Back") { act(.takeBack(item)) }.font(.footnote.weight(.semibold)).frame(minHeight: 44)
        }
      } else {
        seen
        more
      }
    }
  }

  /// "8 Not Seen" or "All Seen" is all it shows; the full count is read out.
  private var seen: some View {
    let all = item.seen.rest.isEmpty && item.seen.main.hasPrefix("Seen by All")
    return Button {
      act(.seen(item))
    } label: {
      Group {
        if all {
          Label("All Seen", systemImage: "checkmark")
        } else {
          Text(item.seen.rest.isEmpty ? item.seen.main : item.seen.rest)
        }
      }
      .font(.footnote.weight(.semibold))
      .frame(minHeight: 44)
    }
    .accessibilityLabel(item.seen.text)
    .accessibilityHint("Shows who has seen it")
  }

  /// Held down, as a message in Messages is: Copy, and what the ⋯ has.
  @ViewBuilder private var held: some View {
    if !item.shareText.isEmpty {
      Button("Copy", systemImage: "doc.on.doc") { UIPasteboard.general.string = item.shareText }
    }
    if !item.waiting {
      choices
    } else if item.canTakeBack {
      Button("Take It Back", systemImage: "arrow.uturn.backward", role: .destructive) { act(.takeBack(item)) }
    }
  }

  @ViewBuilder private var choices: some View {
    Button("Edit", systemImage: "pencil") { act(.edit(item)) }
    if item.isReminder {
      Button(item.pinned ? "Unpin" : "Pin", systemImage: item.pinned ? "pin.slash" : "pin") {
        Task { await model.pin(item, on: !item.pinned) }
      }
      if !item.shareText.isEmpty {
        ShareLink(item: item.shareText, subject: Text("Reminder")) {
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
