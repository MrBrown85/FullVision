import EventKit
import EventKitUI
import SwiftUI

/// Add to Calendar on a piece's card (Colin, Dec 21): Apple's own New Event, filled in with the title and the day it is
/// due. The student picks the calendar and taps Add. It runs outside the app, so FullVision never asks to see the
/// student's calendar and never reads it.
struct AddToCalendar: UIViewControllerRepresentable {
  let title: String
  let course: String
  let due: Date
  let link: URL
  /// Add or Cancel was tapped: the sheet closes.
  let done: @MainActor () -> Void

  func makeUIViewController(context: Context) -> EKEventEditViewController {
    let store = EKEventStore()
    let event = EKEvent(eventStore: store)
    event.title = title
    event.isAllDay = true
    event.startDate = due
    event.endDate = due
    event.notes = course + " · FullVision"
    event.url = link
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
  /// The day to put in a calendar: a revision's revise-by day, else the due date. None once it is in.
  var calendarDay: Date? {
    guard [.toDo, .missing, .revise].contains(stand) else { return nil }
    return stand == .revise ? Day(revision?.revise_by)?.date : due?.date
  }
}
