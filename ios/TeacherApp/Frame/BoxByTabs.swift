import FullVisionKit
import SwiftUI
import VisionKit

/// The box Observe and Bulletins are written in, at rest: the tab bar's accessory, as Apple's own apps put a screen's
/// main action. It sits just above the tabs, and moves in beside the one on screen when they shrink to it (Colin, Dec 25
/// 2026; docs/decisions/2026-12-25-boxes-by-the-tabs.md). A tap opens the card on the keyboard, in the screen
/// itself. iOS 26.1 and later; on 26.0 each screen draws its own.
struct BoxByTabs: ViewModifier {
  let tab: String
  let observing: ObsComposing
  let bulletins: Bulletins?

  private var shown: Bool {
    switch tab {
    case "observe": !observing.open && !observing.sweeping
    case "bulletins": bulletins.map { $0.feed?.offered == true && !$0.isWriting } ?? false
    default: false
    }
  }

  func body(content: Content) -> some View {
    if #available(iOS 26.1, *) {
      content.tabViewBottomAccessory(isEnabled: shown) {
        if tab == "bulletins", let bulletins {
          BulletinBox(composer: bulletins.composer, draft: bulletins.composing)
        } else {
          ObsBox(composing: observing)
        }
      }
    } else {
      content
    }
  }
}

struct ObsBox: View {
  let composing: ObsComposing

  var body: some View { BoxWords(words: "What did you notice?", leading: 18) { composing.write() } }
}

/// A + for what can go in a bulletin, and the words.
struct BulletinBox: View {
  let composer: BulletinComposing
  let draft: BulletinDraft

  var body: some View {
    HStack(spacing: 0) {
      Menu {
        if VNDocumentCameraViewController.isSupported {
          Button("Take a Photo", systemImage: "camera") { composer.camera = true }
        }
        Button("Add a Photo", systemImage: "photo") { composer.fromPhotos = true }
        Button("Add a File", systemImage: "paperclip") { composer.fromFiles = true }
        Button("Add a Link", systemImage: "link") { composer.linking = true }
        Button("Make It a Reminder", systemImage: "pin") {
          draft.isReminder = true
          composer.calling = true
        }
      } label: {
        Image(systemName: "plus").font(.body.weight(.medium)).foregroundStyle(Color.ink)
          .frame(width: 48).frame(maxHeight: .infinity).contentShape(.rect)
      }
      .accessibilityLabel("Add to a Bulletin")
      BoxWords(words: "Write a Bulletin", leading: 0) { composer.calling = true }
    }
  }
}

private struct BoxWords: View {
  let words: String
  let leading: CGFloat
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      Text(words).foregroundStyle(Color.ink2).lineLimit(1)
        .padding(.leading, leading).padding(.trailing, 18)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
  }
}

extension View {
  /// The box on iOS 26.0, at the foot of its screen.
  func drawnByScreen() -> some View {
    frame(height: 48).glassEffect(.regular.interactive(), in: .capsule)
      .padding(.horizontal, 16).padding(.vertical, 8)
  }
}
