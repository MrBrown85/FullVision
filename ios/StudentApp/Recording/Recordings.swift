import Foundation
import Observation
import StudentAPI

/// The open class's pieces that take a recording or a link (rec-list), for the cards, and each one opened, kept while
/// the student looks at something else so an upload carries on.
@MainActor @Observable
final class Recordings {
  private(set) var rows: [String: RecListRow] = [:]
  private var opened: [String: Recording] = [:]
  private unowned let session: Session

  init(session: Session) { self.session = session }

  /// Asked quietly: a list that does not come leaves the cards as they were.
  func read() async {
    guard let me = session.signedIn, let got = try? await session.server.recList(me) else { return }
    rows = Dictionary(got.recordings.map { ($0.assessment_id, $0) }, uniquingKeysWith: { $1 })
  }

  func summary(_ piece: String) -> RecSummary? { rows[piece]?.summary }

  func recording(_ piece: Piece) -> Recording {
    if let made = opened[piece.id] { return made }
    let made = Recording(piece: piece.id, title: piece.title, session: session)
    opened[piece.id] = made
    return made
  }

  /// What the card's button says: Record Your Work, Keep Going with what is saved, or Your Recording once sent.
  func button(_ piece: String) -> (words: String, icon: String) {
    switch summary(piece)?.status ?? "none" {
    case "draft": ("Keep Going", "waveform")
    case "revise": ("Revise Your Recording", "arrow.clockwise")
    case "sent", "returned": ("Your Recording", "waveform")
    default: ("Record Your Work", "mic")
    }
  }
}
