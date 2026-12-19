import FullVisionKit
import SwiftUI
import UserNotifications

/// App Icon Count in Settings: To Grade over every class, on the app's icon.
struct GradeSettings: View {
  @Environment(Teacher.self) private var teacher
  @AppStorage(IconCount.key) private var isOn = false
  @State private var refused = false

  var body: some View {
    Section {
      Toggle("App Icon Count", isOn: $isOn)
      if refused {
        Link("Allow It in iPhone Settings", destination: URL(string: UIApplication.openNotificationSettingsURLString)!)
      }
    } footer: {
      Text("Shows how much is waiting to grade, in all your classes, on FullVision’s icon.")
    }
    .onChange(of: isOn) { Task { await turned() } }
  }

  private func turned() async {
    if isOn {
      refused = (try? await UNUserNotificationCenter.current().requestAuthorization(options: .badge)) != true
      if refused { isOn = false }
    }
    await IconCount.show(teacher)
  }
}

/// The number on the icon: the web page's own count (shared/app-badge-teacher.ts), none while the switch is off.
@MainActor enum IconCount {
  static let key = "fv-app-badge"

  static func show(_ teacher: Teacher) async {
    let isOn = UserDefaults.standard.bool(forKey: key)
    guard let count: Int = isOn ? await teacher.grade("iconCount") : 0 else { return }
    try? await UNUserNotificationCenter.current().setBadgeCount(count)
  }
}
