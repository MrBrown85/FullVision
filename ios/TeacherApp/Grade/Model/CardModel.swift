import Foundation
import FullVisionKit

/// A card in the grader's order: a student, or a pair or group, on one assessment.
struct GradePage: Decodable, Hashable, Identifiable, Sendable {
  let aid: String
  let sid: String
  let name: String
  let graded: Bool
  /// One student's pieces: which this is, with Not In or Missing after it.
  let piece: String?
  var id: String { aid + " " + sid }
}

/// One card, as Pack/card.mjs gives it.
struct GradeCard: Decodable, Equatable, Sendable {
  struct Chip: Decodable, Hashable, Sendable { let text: String, sid: String?, status: String? }

  /// The rows of one student, or of the group when the piece is split between them.
  struct Part: Decodable, Equatable, Sendable {
    struct Overall: Decodable, Equatable, Sendable { let text: String, tone: Int }
    let name: String
    let sid: String
    let overall: Overall?
    let held: Bool?
    let rows: [GradeRow]
  }

  struct Points: Decodable, Equatable, Sendable {
    let max: Double
    /// The total as the page writes it (formatPoints).
    let maxText: String
    let text: String
    let percent: String
    let bonus: Bool
    let factored: String
    let names: [String]
  }
  struct Completion: Decodable, Equatable, Sendable { let mark: String }
  struct Comment: Decodable, Equatable, Sendable { let label: String, text: String, bank: Bool }

  struct Bar: Decodable, Equatable, Sendable {
    struct Revision: Decodable, Equatable, Sendable { let id: String }
    enum Act: String, Decodable, Sendable { case none, next, waiting, `return` }
    let act: Act
    let state: String
    let still: String
    let revise: Bool
    let revision: Revision?
    let takeBack: Bool
  }

  struct More: Decodable, Equatable, Sendable {
    struct Status: Decodable, Equatable, Identifiable, Sendable {
      let sid: String
      let name: String
      let status: String
      /// Whether Missing and Excused can be picked.
      let may: Bool
      let hint: String
      var id: String { sid }
    }
    struct Rejoin: Decodable, Equatable, Sendable { let message: String }
    let statuses: [Status]
    let rejoin: Rejoin?
    let view: String?
    let unsubmit: Asks?
  }

  let sid: String
  let title: String
  let name: String
  let locked: Bool
  let chips: [Chip]
  let work: CardWork?
  let note: String
  let parts: [Part]
  let points: Points?
  let completion: Completion?
  let comment: Comment
  let bar: Bar
  let more: More
}

/// A question, in the web page's words.
struct Asks: Decodable, Equatable, Sendable { let title: String, message: String }

/// A criterion or a competency, and its level.
struct GradeRow: Decodable, Equatable, Identifiable, Sendable {
  struct Level: Decodable, Equatable, Sendable {
    let value: Int
    let code: String
    let tone: Int
    let on: Bool
    let said: String
  }
  struct Mod: Decodable, Equatable, Sendable { let value: Int, on: Bool, can: Bool, said: String }
  struct Word: Decodable, Equatable, Sendable { let name: String, tone: Int, text: String }
  struct Own: Decodable, Equatable, Sendable { let sid: String, name: String, label: String, text: String }

  struct Checks: Decodable, Equatable, Sendable {
    struct Check: Decodable, Equatable, Sendable { let id: String, label: String, on: Bool }
    struct Level: Decodable, Equatable, Sendable { let name: String, tone: Int, checks: [Check] }
    let ticked: Int
    let suggested: String
    let tone: Int
    let hint: String
    let levels: [Level]
  }

  /// What ⋯ on a split card's row moves: each member off the group's row, or one member back.
  enum More: String, Decodable, Sendable { case group, member }

  let id: String
  let sid: String
  let criterion: Bool
  let name: String
  let buttons: [Level]
  let mods: [Mod]
  let mixed: Bool
  /// A Six-Point row's score in words.
  let now: String
  let checks: Checks?
  let words: [Word]
  let comment: String
  let suggest: String
  let own: [Own]
  let more: More?

  var level: Level? { buttons.first(where: \.on) }
}

/// A level Grade From Paper can set.
struct PaperLevel: Decodable, Equatable, Sendable { let value: Int, title: String, tone: Int }

struct CardWork: Decodable, Equatable, Sendable {
  struct NotIn: Decodable, Equatable, Sendable {
    struct Paper: Decodable, Equatable, Sendable {
      let title: String
      let can: Bool
      let levels: [PaperLevel]
    }
    let add: String
    let late: String
    let paper: Paper?
  }
  struct File: Decodable, Equatable, Identifiable, Sendable {
    let id: String
    let label: String
    /// nil when the page can't be marked up.
    let marks: [WorkMark]?
  }
  struct Lines: Decodable, Equatable, Sendable { let title: String, rest: [String] }
  struct Kept: Decodable, Equatable, Sendable { let kind: String, what: String, app: String, button: String }

  let notIn: NotIn?
  let line: String?
  let files: [File]?
  let note: String?
  let writing: Lines?
  let recording: Bool?
  let kept: Kept?
}

/// One of the teacher's marks, as the web page keeps it (shared/markup-draw.ts).
struct WorkMark: Codable, Equatable, Sendable {
  enum Kind: String, Codable, Sendable { case pen, highlight, note, tick, cross }
  enum Ink: String, Codable, CaseIterable, Sendable {
    case red, green, blue
    var kit: Marking.Ink { self == .red ? .red : self == .green ? .green : .blue }
  }
  var id: String
  var type: Kind
  var color: Ink?
  var width: Double?
  var points: [[Double]]?
  var x: Double?
  var y: Double?
  var text: String?

  var kit: PageMark {
    let kind: PageMark.Kind =
      switch type {
      case .pen: .pen
      case .highlight: .highlight
      case .note: .note
      case .tick: .tick
      case .cross: .cross
      }
    return PageMark(kind: kind, points: points, x: x, y: y, text: text, color: color?.kit)
  }
}
