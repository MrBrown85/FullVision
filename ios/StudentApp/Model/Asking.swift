import AppIntents
import Foundation

/// Siri and Shortcuts (Colin, Dec 19): "What's due in FullVision?" and "What's due tomorrow in FullVision?", answered
/// from what the app last read (Shared/Glance.swift), on the phone.
struct WhatIsDue: AppIntent {
  static let title: LocalizedStringResource = "What’s Due"
  static let description = IntentDescription("What you have to do now, and what is due next.")

  func perform() async throws -> some IntentResult & ProvidesDialog {
    .result(dialog: IntentDialog(stringLiteral: Saying.due(Glance.all(), on: Date())))
  }
}

struct DueTomorrow: AppIntent {
  static let title: LocalizedStringResource = "What’s Due Tomorrow"
  static let description = IntentDescription("What is due tomorrow.")

  func perform() async throws -> some IntentResult & ProvidesDialog {
    .result(dialog: IntentDialog(stringLiteral: Saying.tomorrow(Glance.all(), on: Date())))
  }
}

struct FullVisionShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: WhatIsDue(),
      phrases: [
        "What’s due in \(.applicationName)", "What do I have to do in \(.applicationName)",
        "Check \(.applicationName)",
      ], shortTitle: "What’s Due", systemImageName: "checklist")
    AppShortcut(
      intent: DueTomorrow(),
      phrases: ["What’s due tomorrow in \(.applicationName)", "\(.applicationName) tomorrow"],
      shortTitle: "Due Tomorrow", systemImageName: "calendar")
  }
}

/// What Siri says.
enum Saying {
  static let signedOut = "Open FullVision and sign in with your card first."

  static func due(_ glances: [Glance], on day: Date) -> String {
    guard !glances.isEmpty else { return signedOut }
    let items = Glance.sorted(glances.flatMap(\.items))
    let now = Glance.toDo(items, on: day)
    let later = items.filter { item in !now.contains(item) }
    let next = later.first.map { " Next up: \($0.title), \(small(Glance.when($0, on: day)))." } ?? ""
    guard !now.isEmpty else { return "You’re all caught up." + next }
    let list = now.prefix(4).map { "\($0.title), \(small(Glance.when($0, on: day)))" }.joined(separator: "; ")
    let more = now.count > 4 ? "; and \(now.count - 4) more" : ""
    return "You have \(now.count) to do: \(list)\(more)." + next
  }

  /// "Due Tomorrow" as said in a sentence: "due tomorrow". Day names keep their capital.
  private static func small(_ words: String) -> String {
    let names = Calendar.current.shortWeekdaySymbols + Calendar.current.shortMonthSymbols
    return words.split(separator: " ").map { word in
      names.contains { word.hasPrefix($0) } ? String(word) : word.lowercased()
    }
    .joined(separator: " ")
  }

  static func tomorrow(_ glances: [Glance], on day: Date, calendar: Calendar = .current) -> String {
    guard !glances.isEmpty else { return signedOut }
    guard let tomorrow = calendar.date(byAdding: .day, value: 1, to: day) else { return "" }
    let due = Glance.sorted(glances.flatMap(\.items)).filter { item in
      item.kind != .missing && item.due.map { calendar.isDate($0, inSameDayAs: tomorrow) } == true
    }
    guard !due.isEmpty else { return "Nothing is due tomorrow." }
    let course = { (item: Glance.Item) in
      glances.count > 1 ? " for " + (glances.first { $0.enrollment == item.enrollment }?.course ?? "") : ""
    }
    return "Due tomorrow: " + due.map { $0.title + course($0) }.joined(separator: "; ") + "."
  }
}
