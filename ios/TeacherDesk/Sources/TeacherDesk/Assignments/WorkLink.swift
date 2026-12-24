import Foundation
import TeacherKit

/// What another page asks of Assignments as it opens it: a card to open, a student to pick, or a choice of Show's. The
/// page takes it as it opens.
struct WorkLink {
  enum Wall { case opened, afterAddWork }

  let classId: Door.ClassId
  var open: Door.AssessmentId?
  var student: Door.StudentId?
  var show: Rules.WorkShow?
  /// The groups asking to work together on the card it opens.
  var isAsking = false
  /// The Work Wall of the card it opens. After Add Work, the keyboard is back on that button.
  var wall: Wall?
  /// The Grader, on these students in this order, for the card it opens.
  var grade: [Door.StudentId] = []
}

extension Desk {
  /// Opens Assignments on what `link` asks, in whichever class it is of.
  func openWork(_ link: WorkLink) {
    workLink = link
    if link.show != nil { Task { try? await door.setAssignView(.assess) } }
    Task {
      if link.classId != classId { await openClass(link.classId) }
      // The page is made afresh to take it, though it may be the one on screen.
      place = .page(.assignments)
      workVisit += 1
    }
  }
}

extension Desk {
  /// Its own print box, over the page. A score still in its box is saved first, and prints.
  func print(_ work: Rules.Work) async {
    await finish()
    printing = PrintWork(classId: work.classId, assessmentId: work.assessmentId)
  }
}
