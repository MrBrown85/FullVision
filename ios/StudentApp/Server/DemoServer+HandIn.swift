import FullVisionKit
import Foundation
import StudentAPI
import UIKit

/// Demo Mode's handing in: what was handed in, kept on the device until Sign Out.
extension DemoServer {
  func sampleWork() throws(Refusal) -> DemoClass.Sample {
    do { return try DemoClass.sample(revising: revising) } catch { throw Refusal() }
  }

  func work(_ signedIn: SignedIn) throws(Refusal) -> WorkReply {
    var reply = try sampleWork().work
    let titles = try samples().flatMap(\.assessments).reduce(into: [:]) { $0[$1.id] = $1.title }
    for at in reply.assessments.indices {
      let piece = reply.assessments[at]
      // The web's #demo-card-rec piece takes a recording or a link (s/rec.ts).
      if titles[piece.id] == Self.recordingTitle {
        reply.assessments[at].takes = Takes(photos: false, files: false, writing: false, recording: true, link: true)
        if let rec = recordings[piece.id], rec.status == "sent" {
          reply.assessments[at].sent = SentWork(
            submission_id: piece.id, sent_at: rec.sent_at ?? "", sent_by: "student", on_paper: false, is_late: false,
            pages: 0, grading: false, can_change: true)
        }
      }
      guard let mine = handed[piece.id] else { continue }
      // The poster's teacher has started on it, as on the web page.
      let grading = titles[piece.id] == "Disease Research Poster"
      reply.assessments[at].sent = SentWork(
        submission_id: mine.submission, sent_at: mine.at.formatted(.iso8601), sent_by: "student", on_paper: false,
        is_late: piece.late_now, note: mine.note, pages: mine.files.count, grading: grading,
        can_change: !grading && piece.open,
        writing: mine.writing.map { WritingBody($0).words.count }, kept: mine.kept)
    }
    return reply
  }

  func feedback(_ signedIn: SignedIn) throws(Refusal) -> FeedbackReply {
    var reply = try sampleWork().feedback
    for at in reply.assessments.indices where handed[reply.assessments[at].id]?.way == .revision {
      reply.assessments[at].revision?.state = "sent"
      reply.assessments[at].revision?.revision_version = 2
    }
    // A recording returned for revision is asked for again as photos are: To Do has it, with what to fix.
    if let rec = recordings.values.first ?? (try? DemoClass.recording(recordingSample))?.rec, rec.status == "revise",
      let piece = rec.assessment_id, let fix = rec.revise
    {
      let revision = Revision(state: "open", what_to_fix: fix.what_to_fix, revise_by: fix.revise_by)
      if let at = reply.assessments.firstIndex(where: { $0.id == piece }) {
        reply.assessments[at].revision = revision
      } else {
        reply.assessments.append(PieceFeedback(id: piece, revision: revision))
      }
    }
    for (piece, kept) in reflected {
      if let at = reply.assessments.firstIndex(where: { $0.id == piece }) {
        reply.assessments[at].reflection = kept
      } else {
        reply.assessments.append(PieceFeedback(id: piece, reflection: kept))
      }
      if kept.makes_sense == "yes", let plan = kept.plan {
        reply.last_plan = LastPlan(assessment_id: piece, plan: plan, sent_at: kept.sent_at)
      }
    }
    return reply
  }

  func start(_ sending: Sending, _ signedIn: SignedIn) throws(Refusal) -> StartReply {
    // The same request again is the same send, as the server has it.
    let files = started[sending.request]?.1 ?? sending.pages.map { _ in UUID().uuidString }
    started[sending.request] = (sending, files)
    if files.isEmpty { _ = try finish(sending.way, sending.request, files: [], signedIn) }
    return StartReply(
      ok: true, submission_id: sending.request, state: files.isEmpty ? "sent" : "sending",
      files: files.enumerated().map { at, id in
        UploadLink(file_id: id, page: at + 1, upload_url: "demo:mine/\(id)", thumb_upload_url: "demo:mine/\(id)-thumb")
      })
  }

  /// Slow enough to see, as a real one is.
  func put(_ jpeg: Data, at url: URL) async throws(Refusal) {
    try? await Task.sleep(for: .milliseconds(250))
    pictures[url] = jpeg
  }

  func finish(_ way: Way, _ submission: String, files: [String], _ signedIn: SignedIn) throws(Refusal) -> FinishReply {
    guard let (sending, _) = started.removeValue(forKey: submission) else { throw Refusal(code: "not_found") }
    let mine = Handed(
      submission: submission, way: way, files: files, note: sending.note,
      writing: sending.draft == nil ? nil : drafts.removeValue(forKey: sending.piece)?.body)
    handed[sending.piece] = mine
    return FinishReply(
      ok: true, submission_id: submission, sent_at: mine.at.formatted(.iso8601), late: false, pages: files.count)
  }

  func unsend(_ piece: String, revision: Bool, _ signedIn: SignedIn) {
    guard let mine = handed.removeValue(forKey: piece) else { return }
    if let writing = mine.writing, drafts[piece] == nil { drafts[piece] = Draft(body: writing, rev: 1) }
  }

  /// The sample's returned lab has one page in.
  func ownPages(_ piece: String, _ signedIn: SignedIn) throws(Refusal) -> [WorkFile] {
    let sample = try sampleWork().work.assessments.first { $0.id == piece }?.sent
    let pictures = Self.samplePages(piece)
    let first =
      sample.map { sent in
        pictures.enumerated().map { at, picture in
          WorkFile(
            file_id: "sample-\(at + 1)", submission_id: sent.submission_id, version: 1, page: at + 1,
            url: "demo:" + picture.image, thumb_url: "demo:" + picture.image)
        }
      } ?? []
    guard let mine = handed[piece] else { return first }
    return first
      + mine.files.enumerated().map { at, id in
        WorkFile(
          file_id: id, submission_id: mine.submission, version: first.isEmpty ? 1 : 2, page: at + 1,
          url: "demo:mine/\(id)",
          thumb_url: "demo:mine/\(id)-thumb")
      }
  }

  /// Ms. Rivera's marks on Cece's sample page (s/feedback.ts, DEMO_MARKUP), on the pieces set to show them.
  func markup(_ piece: String, _ signedIn: SignedIn) throws(Refusal) -> MarkupReply {
    let files = Self.samplePages(piece).enumerated().map { MarkedFile(file_id: "sample-\($0 + 1)", marks: $1.marks) }
    return MarkupReply(ok: true, files: files)
  }

  /// A sample piece's own pages (s/feedback.ts, DEMO_MARKUP), else the lab's one page.
  private static func samplePages(_ piece: String) -> [DemoClass.Marked] {
    let pages = (try? DemoClass.markup()[piece]) ?? []
    return pages.isEmpty ? [DemoClass.Marked(image: "cell-lab-cece-1", marks: nil)] : pages
  }

  /// Demo Mode has no group-mate's pictures: the web page's demo shows the student's own here too.
  func groupPages(_ piece: String, _ signedIn: SignedIn) throws(Refusal) -> [WorkFile] {
    try ownPages(piece, signedIn)
  }

  func writing(_ piece: String, _ signedIn: SignedIn) -> WritingReply {
    let sent = handed[piece].flatMap { mine in
      mine.writing.map { SentWriting(submission_id: mine.submission, version: mine.way == .revision ? 2 : 1, body: $0) }
    }
    return WritingReply(ok: true, draft: drafts[piece], sent: [sent].compactMap(\.self))
  }

  func save(_ body: WireWritingBody, over rev: Int, for piece: String, _ signedIn: SignedIn) -> Int {
    drafts[piece] = Draft(body: body, rev: rev + 1)
    return rev + 1
  }
}

/// Demo Mode keeps a file handed in as it is on the device, as the web page's demo does (s/send-kept.ts).
extension DemoServer {
  func fileStart(_ file: AloneStart, _ signedIn: SignedIn) -> FileStartReply {
    if handed[file.piece]?.submission == file.request {
      return FileStartReply(ok: true, submission_id: file.request, state: "sent")
    }
    handed[file.piece] = Handed(
      submission: file.request, way: file.way, files: [], note: file.note, writing: nil, kept: file.kind)
    return FileStartReply(ok: true, submission_id: file.request, state: "sent")
  }
  func putFile(_ data: Data, type: String, at url: URL) {}
  func fileFinish(_ submission: String, _ signedIn: SignedIn) -> FileFinishReply {
    FileFinishReply(ok: true, submission_id: submission)
  }
}
