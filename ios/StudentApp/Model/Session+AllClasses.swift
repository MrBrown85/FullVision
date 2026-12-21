import Foundation

/// All Classes (Model/AllClasses.swift): opened from the class's title or Settings when the student has more than one
/// class, and left by picking a class or following anything in it.
extension Session {
  /// The student's classes, in the order Switch Class lists them.
  var classIds: [String] {
    guard case .page(let page) = place else { return [] }
    return page.reply.classes.map(\.enrollment_id)
  }

  func showEveryClass() {
    everyClass = true
    Task { await readEveryClass() }
  }

  /// Every class read again, as Background Refresh reads them, so the list is current.
  func readEveryClass() async {
    guard let me = signedIn else { return }
    await showOutside()
    for enrollment in classIds where enrollment != me.enrollment {
      await refresh(SignedIn(token: me.token, enrollment: enrollment))
    }
  }

  func allClasses(today: Date = Date(), day: Date? = nil) -> AllClasses {
    AllClasses(outside.glances(), classes: classIds, today: today, day: day)
  }
}
