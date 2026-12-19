import CoreGraphics
import StudentAPI

/// The teacher's marks on one page, placed for the page as it is shown (s/work-marks.ts): lines and highlights, ticks
/// and crosses, and the notes numbered in order. A place is a share of the page from its top left; a mark with no place
/// on the page, or not one of the five kinds, is left out, as on the web page.
struct Marking: Equatable {
  enum Ink: Equatable { case red, green, blue }
  struct Line: Equatable {
    let points: [CGPoint]
    let ink: Ink
    let highlight: Bool
  }
  struct Sign: Equatable {
    let at: CGPoint
    let ink: Ink
    let tick: Bool
  }
  struct Note: Equatable, Identifiable {
    let number: Int
    let at: CGPoint
    let text: String
    var id: Int { number }
  }

  var lines: [Line] = []
  var signs: [Sign] = []
  var notes: [Note] = []

  var isEmpty: Bool { lines.isEmpty && signs.isEmpty && notes.isEmpty }

  /// `turn`: how far the picture is turned to show it, in degrees clockwise. The marks were made on the picture as
  /// it was taken, so each place turns with it.
  init(_ marks: [Mark], turn: Int = 0) {
    for mark in marks.prefix(500) {
      let ink = Self.ink(mark.color)
      switch mark._type {
      case .pen, .highlight:
        let points = (mark.points ?? []).compactMap { pair in
          pair.count == 2 ? Self.place(pair[0], pair[1], turn) : nil
        }
        guard points.count >= 2, points.count == mark.points?.count else { continue }
        let highlight = mark._type == .highlight
        lines.append(
          Line(points: points, ink: mark.color == nil ? (highlight ? .blue : .red) : ink, highlight: highlight))
      case .note:
        let text = (mark.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard let at = Self.place(mark.x, mark.y, turn), !text.isEmpty else { continue }
        notes.append(Note(number: notes.count + 1, at: at, text: String(text.prefix(500))))
      case .tick, .cross:
        guard let at = Self.place(mark.x, mark.y, turn) else { continue }
        let tick = mark._type == .tick
        signs.append(Sign(at: at, ink: mark.color == nil ? (tick ? .green : .red) : ink, tick: tick))
      }
    }
  }

  private static func ink(_ color: Mark.colorPayload?) -> Ink {
    switch color {
    case .green: .green
    case .blue: .blue
    default: .red
    }
  }

  /// A place on the picture as taken, where it lands once the picture is turned; nil when it is off the page.
  static func place(_ x: Double?, _ y: Double?, _ turn: Int) -> CGPoint? {
    guard let x, let y, (0...1).contains(x), (0...1).contains(y) else { return nil }
    switch turn {
    case 90: return CGPoint(x: 1 - y, y: x)
    case 180: return CGPoint(x: 1 - x, y: 1 - y)
    case 270: return CGPoint(x: y, y: 1 - x)
    default: return CGPoint(x: x, y: y)
    }
  }
}
