import Foundation
import StudentAPI

/// Each class's page as it was last read, kept on the phone so the app still opens with no connection (Colin, Dec 19).
/// It is the student's own results, so it is locked with the phone (complete file protection), left out of backups,
/// and gone at Sign Out or when the session ends. Never for Demo Mode.
struct LastPages: Sendable {
  struct Kept: Codable {
    let at: Date
    let page: PageReply
    let work: WorkReply?
    let feedback: FeedbackReply?
    let groups: GroupWorkReply?

    var isIn: WhatIsIn { WhatIsIn(work: work, feedback: feedback, groups: groups) }
  }

  var drafts = Drafts(folder: URL.applicationSupportDirectory.appending(path: "LastPages"))

  func keep(_ page: PageReply, _ isIn: WhatIsIn, at: Date = Date()) {
    let kept = Kept(at: at, page: page, work: isIn.work, feedback: isIn.feedback, groups: isIn.groups)
    drafts.keep(kept, page.student.enrollment_id, "page")
  }
  func read(_ enrollment: String) -> Kept? { drafts.read(enrollment, "page", as: Kept.self) }
  func empty() { drafts.empty() }
}
