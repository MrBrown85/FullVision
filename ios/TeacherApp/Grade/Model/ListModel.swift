import Foundation

/// The Grade tab as Pack/list.mjs gives it.
struct GradeList: Decodable, Equatable, Sendable {
  struct Segment: Decodable, Equatable, Sendable { let value: String, title: String }

  struct Row: Decodable, Equatable, Identifiable, Sendable {
    let id: String
    let title: String
    let quiz: Bool
    let waiting: Int
    let asking: Int
    let chips: [Chip]
    /// "Due Dec 24"; empty with no due date.
    let due: String
    /// "1 Missing", "3 To Return" and "9 Not In"; empty for none.
    let missing: String
    let toReturn: String
    let notIn: String
    /// "All Graded", or how many are where no count of work says what is left; often empty.
    let graded: String

    var toGrade: String { waiting > 0 ? "\(waiting) to Grade" : "" }
  }

  /// One of the chips on the Mac's card for the piece (features/assignments/model/card.ts). A category has the website's
  /// colours for it, but for No Category.
  struct Chip: Decodable, Hashable, Sendable { let look: String, name: String, fill: UInt32?, text: UInt32? }

  /// Work not assigned yet: only the teacher sees it.
  struct Draft: Decodable, Equatable, Identifiable, Sendable { let id: String, title: String, due: String }

  /// One date's pieces, under its heading.
  struct Day: Decodable, Equatable, Identifiable, Sendable {
    let title: String
    let rows: [Row]
    var id: String { title }
  }

  /// A piece with drafts on it, and what Return N asks.
  struct Return: Decodable, Equatable, Identifiable, Sendable {
    struct Ask: Decodable, Equatable, Sendable { let title: String, message: String, button: String }
    let id: String
    let title: String
    let drafts: Int
    let names: String
    let date: String
    let ask: Ask
  }

  let mode: String
  let segments: [Segment]
  let days: [Day]
  let returns: [Return]
  /// Only on All.
  let drafts: [Draft]
  /// How many of the filter's parts are in use.
  let filters: Int
  /// Whether the class has any assessment at all.
  let any: Bool
}

struct FilterPart: Decodable, Equatable, Identifiable, Sendable {
  struct Choice: Decodable, Equatable, Identifiable, Sendable {
    let kind: String
    let value: String
    let title: String
    let on: Bool
    var id: String { value }
  }
  let title: String
  let choices: [Choice]
  var id: String { title }
}

/// What a piece's ⋯ offers.
struct PieceMenu: Decodable, Equatable, Sendable {
  let title: String
  let line: String
  /// A quiz's answers waiting; 0 on any other piece.
  let quiz: Int
  let waiting: Int
  let firstWaiting: String
  let notIn: Int
  let notInNames: String
  let firstNotIn: String?
  let scan: Bool
  let wall: Bool
  let everyone: Int
}

struct AskingGroup: Decodable, Hashable, Identifiable, Sendable {
  let id: String
  let askedAt: String
  let names: String
  let note: String
}

/// A student in a group students made, and where they could go.
struct GroupMove: Decodable, Equatable, Identifiable, Sendable {
  struct Place: Decodable, Equatable, Sendable { let value: String, title: String }
  let id: String
  let name: String
  let first: String
  let to: [Place]
}
