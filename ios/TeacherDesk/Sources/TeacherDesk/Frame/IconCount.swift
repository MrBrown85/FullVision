import SwiftUI
import UserNotifications

/// FullVision's icon in the Dock, and whether macOS lets it have a number, which it asks the teacher the first time.
struct DockIcon {
  #if os(macOS)
    var show: @MainActor (Int) -> Void = { NSApplication.shared.dockTile.badgeLabel = $0 > 0 ? "\($0)" : nil }
  #else
    var show: @MainActor (Int) -> Void = { UNUserNotificationCenter.current().setBadgeCount($0) }
  #endif
  var allow: @MainActor () async -> Bool = {
    let centre = UNUserNotificationCenter.current()
    _ = try? await centre.requestAuthorization(options: .badge)
    return await centre.notificationSettings().badgeSetting == .enabled
  }
}

/// The App Icon Count: how much is waiting To Grade, over every class that isn't archived (data-api/iconCount.ts).
/// Whether it is on is kept with this Mac's classes, so it goes when the teacher signs out.
extension Desk {
  private static let kept = "fv-app-badge"

  func turnIconCount(_ isOn: Bool) async {
    guard isOn else {
      store.remove(Self.kept)
      return stopIconCount()
    }
    let isAllowed = await dock.allow()
    guard phase == .open else { return }
    guard isAllowed else {
      isIconRefused = true
      return
    }
    _ = store.set(Self.kept, "1")
    startIconCount()
  }

  /// Counts, if the switch was left on.
  func startIconCount() {
    isIconCounted = store.get(Self.kept) == "1"
    countIcon()
  }

  func stopIconCount() {
    isIconCounted = false
    iconCount?.cancel()
    dock.show(0)
  }

  /// Many changes in a row count once, when they stop.
  func countIcon() {
    guard isIconCounted else { return }
    iconCount?.cancel()
    iconCount = Task {
      try? await Task.sleep(for: .seconds(1.5))
      guard !Task.isCancelled, let count = try? await door.countToGrade(), !Task.isCancelled else { return }
      dock.show(Int(count))
    }
  }
}

/// Its switch, in the account menu.
struct IconCountSwitch: View {
  let desk: Desk

  var body: some View {
    Toggle(
      "App Icon Count",
      isOn: Binding {
        desk.isIconCounted
      } set: { isOn in
        Task { await desk.turnIconCount(isOn) }
      })
  }
}

/// What it says when macOS doesn't allow it.
struct IconRefused: ViewModifier {
  @Environment(Desk.self) private var desk
  @Environment(\.openURL) private var openURL

  private static let settings = URL(
    string: "x-apple.systempreferences:com.apple.Notifications-Settings.extension?id="
      + (Bundle.main.bundleIdentifier ?? ""))!

  func body(content: Content) -> some View {
    content.alert("Notifications Are Off for FullVision", isPresented: Bindable(desk).isIconRefused) {
      Button("Open System Settings") { openURL(Self.settings) }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text(
        "To show how much is waiting To Grade on the Dock icon, allow notifications and badges for FullVision in System Settings, then choose App Icon Count again."
      )
    }
  }
}
