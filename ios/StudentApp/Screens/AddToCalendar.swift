import EventKit
import EventKitUI
import SwiftUI

/// Add to Calendar on a piece's card (Colin, Dec 21): Apple's own New Event, filled in with the title, the day it is
/// due, what the piece is (its class, unit, the teacher's words and, on a revision, what to fix) and an alert the day
/// before at the student's reminder time. The student picks the calendar and taps Add. It runs outside the app, so FullVision never asks to see the
/// student's calendar and never reads it.
struct AddToCalendar: UIViewControllerRepresentable {
  let title: String
  let due: Date
  let notes: String
  /// Minutes after midnight the day before; none for no alert.
  let alertAt: Int?
  /// Add or Cancel was tapped: the sheet closes.
  let done: @MainActor () -> Void

  func makeUIViewController(context: Context) -> EKEventEditViewController {
    let store = EKEventStore()
    let event = EKEvent(eventStore: store)
    event.title = title
    event.isAllDay = true
    event.startDate = due
    event.endDate = due
    event.notes = notes
    // An all-day event starts at midnight: the alert counts back from there.
    if let alertAt { event.addAlarm(EKAlarm(relativeOffset: TimeInterval((alertAt - 24 * 60) * 60))) }
    let screen = EKEventEditViewController()
    screen.eventStore = store
    screen.event = event
    screen.editViewDelegate = context.coordinator
    return screen
  }

  func updateUIViewController(_ screen: EKEventEditViewController, context: Context) {}

  func makeCoordinator() -> Closer { Closer(done: done) }

  // Apple calls it on the main thread.
  @MainActor final class Closer: NSObject, @preconcurrency EKEventEditViewDelegate {
    let done: @MainActor () -> Void
    init(done: @escaping @MainActor () -> Void) { self.done = done }

    func eventEditViewController(_ screen: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) {
      done()
    }
  }
}

extension Piece {
  /// The calendar event's notes: the class and unit, the teacher's words, and what to fix on a revision.
  func calendarNotes(_ course: String) -> String {
    let fix = stand == .revise ? revision?.what_to_fix.map { "To fix: " + $0 } : nil
    return [
      [course, assessment.module_name].compactMap { $0 }.joined(separator: " · "), fix, assessment.description,
      "From FullVision",
    ]
    .compactMap { $0?.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }.joined(separator: "\n\n")
  }

  /// The day to put in a calendar: a revision's revise-by day, else the due date. None once it is in.
  var calendarDay: Date? {
    guard [.toDo, .missing, .revise].contains(stand) else { return nil }
    return stand == .revise ? Day(revision?.revise_by)?.date : due?.date
  }
}
