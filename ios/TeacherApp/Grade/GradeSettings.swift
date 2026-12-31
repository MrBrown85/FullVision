import BackgroundTasks
import FullVisionKit
import SwiftUI
import TeacherKit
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
  /// A few times a day iOS wakes the app for a moment; the class is read again so the number is current.
  nonisolated static let refresh = "ca.fullvision.teacher.refresh"

  static func show(_ teacher: Teacher) async {
    let isOn = UserDefaults.standard.bool(forKey: key)
    guard let count = isOn ? (try? await teacher.door.countToGrade()) ?? nil : 0 else { return }
    try? await UNUserNotificationCenter.current().setBadgeCount(Int(count))
    if isOn {
      let next = BGAppRefreshTaskRequest(identifier: refresh)
      next.earliestBeginDate = Date(timeIntervalSinceNow: 2 * 60 * 60)
      try? BGTaskScheduler.shared.submit(next)
    }
  }

  /// How much waits for a teacher who has gone is nobody else's to see.
  static func clear() async { try? await UNUserNotificationCenter.current().setBadgeCount(0) }

  static func refreshed(_ teacher: Teacher) async {
    guard UserDefaults.standard.bool(forKey: key), teacher.phase == .open else { return }
    await teacher.refresh()
    await show(teacher)
  }
}
