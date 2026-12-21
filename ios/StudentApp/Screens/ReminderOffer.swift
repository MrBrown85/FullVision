import FullVisionKit
import StudentAPI
import SwiftUI
import UserNotifications

/// The offer to turn reminders on, at the top of To Do until the student answers it: iOS asks only from their tap, so
/// they know what it is for (Apple's advice on asking).
struct ReminderOffer: View {
  @Environment(Session.self) private var session
  @AppStorage("remindersNotNow") private var notNow = false

  var body: some View {
    let outside = session.outside
    Group {
      if outside.known, outside.allowed == .notDetermined, !notNow {
        Card {
          HStack(alignment: .top, spacing: 12) {
            Image(systemName: "bell.badge").font(.title2).foregroundStyle(Color.action).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
              Text("Notifications").font(.headline)
              Text(
                "Reminders before work is due, alerts for returned work and new bulletins, and a to-do count on the app icon."
              )
              .font(.subheadline).foregroundStyle(Color.ink2)
            }
          }
          HStack(spacing: 12) {
            Button("Not Now") { notNow = true }.buttonStyle(.bordered)
            Button("Turn On") {
              Task {
                _ = await outside.ask()
                await session.showOutside()
              }
            }
            .buttonStyle(.borderedProminent)
          }
          .controlSize(.large)
          .padding(.top, 8)
        }
      }
    }
    .task { await outside.refreshAllowed() }
  }
}

/// Settings' row: whether reminders are on, and the way to turn them on.
struct ReminderSetting: View {
  let classes: [OpenedClass]
  @Environment(Session.self) private var session
  @Environment(\.openURL) private var openURL

  var body: some View {
    let outside = session.outside
    Section {
      switch outside.allowed {
      case .authorized, .provisional, .ephemeral:
        NavigationLink {
          ReminderChoices(classes: classes)
        } label: {
          Label("Notifications", systemImage: "bell.fill")
        }
      case .denied:
        Button("Turn On Notifications in iPhone Settings", systemImage: "bell.slash") {
          if let url = URL(string: UIApplication.openNotificationSettingsURLString) { openURL(url) }
        }
      default:
        Button("Turn On Notifications", systemImage: "bell") {
          Task {
            _ = await outside.ask()
            await session.showOutside()
          }
        }
      }
    }
    .task { await outside.refreshAllowed() }
  }
}
