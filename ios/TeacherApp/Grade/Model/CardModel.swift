import Foundation
import FullVisionKit
import TeacherKit

/// A card in the grader's order: a student, or a pair or group, on one assessment.
struct GradePage: Hashable, Identifiable, Sendable {
  let assessment: Door.AssessmentId
  let student: Door.StudentId
  /// Everyone it grades.
  var students: [Door.StudentId] = []
  let name: String
  var graded = false
  /// One student's pieces: which this is, with Not In or Missing after it.
  var piece = ""
  var id: String { aid + " " + sid }
  /// The ids as the work on the card asks for them (Pack/work.mjs).
  var aid: String { assessment.rawValue }
  var sid: String { student.rawValue }
}

extension GradePage {
  init(_ page: Rules.PhoneGradePage) {
    self.init(
      assessment: page.assessmentId, student: page.studentId, students: page.students, name: page.name,
      graded: page.isGraded, piece: page.piece)
  }
}

extension Rules.PhoneRow {
  var level: Rules.PhoneLevel? { levels.first(where: \.isOn) }
}

/// A question, in the web page's words.
struct Asks: Equatable, Sendable { let title: String, message: String }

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
