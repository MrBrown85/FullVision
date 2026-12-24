import Foundation
import TeacherKit

/// What another page asks of Assignments as it opens it: a card to open, a student to pick, a choice of Show's, or a print
/// box. The page takes it as it opens.
struct WorkLink {
  let classId: Door.ClassId
  var open: Door.AssessmentId?
  var student: Door.StudentId?
  var show: Rules.WorkShow?
  var print: Door.AssessmentId?
  /// The groups asking to work together on the card it opens.
  var isAsking = false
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
