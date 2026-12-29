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
  /// The ids as Add Work asks for them.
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

extension Rules.PhonePageMark {
  /// Where a tick, a cross or a note is.
  var at: Door.PagePoint? { points.first }
  var isLine: Bool { kind == .pen || kind == .highlight }

  /// As the shared drawing takes one.
  var kit: PageMark {
    let kinds: [Rules.PhoneMarkKind: PageMark.Kind] = [
      .pen: .pen, .highlight: .highlight, .note: .note, .tick: .tick, .cross: .cross,
    ]
    return PageMark(
      kind: kinds[kind] ?? .pen, points: isLine ? points.map { [$0.x, $0.y] } : nil, x: isLine ? nil : at?.x,
      y: isLine ? nil : at?.y, text: text, color: ink.kit)
  }
}

extension Door.Ink {
  var kit: Marking.Ink { self == .red ? .red : self == .green ? .green : .blue }
}

extension WritingBody {
  /// The door's writing, as the shared page draws one.
  init(_ writing: Door.OpenedWriting) {
    let item = { (line: Door.WritingLine) in WritingItem(c: line.runs.map(WritingRun.init), lvl: Int(line.depth)) }
    self.init(
      v: 1,
      blocks: writing.blocks.map { block in
        switch block.kind {
        case .ul, .ol: WritingBlock(t: block.kind.rawValue, items: block.lines.map(item))
        case .table: WritingBlock(t: block.kind.rawValue, rows: block.rows.map { $0.map(item) })
        case .p, .h1, .h2: WritingBlock(t: block.kind.rawValue, c: block.lines.first.map { item($0).c } ?? [])
        }
      })
  }
}

extension WritingRun {
  init(_ run: Door.WritingRun) {
    self.init(x: run.text)
    (b, i, u) = (run.isBold ? true : nil, run.isItalic ? true : nil, run.isUnderlined ? true : nil)
    (sup, sub) = (run.raised == .sup ? true : nil, run.raised == .sub ? true : nil)
    h = run.highlight == .none ? nil : run.highlight.rawValue
  }
}
