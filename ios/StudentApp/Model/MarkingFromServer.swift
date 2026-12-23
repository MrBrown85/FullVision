import FullVisionKit
import StudentAPI

extension PageMark {
  /// The server's mark, in the Kit's plain values.
  init(_ mark: Mark) {
    let kind: Kind =
      switch mark._type {
      case .pen: .pen
      case .highlight: .highlight
      case .note: .note
      case .tick: .tick
      case .cross: .cross
      }
    let color: Marking.Ink? =
      switch mark.color {
      case .red: .red
      case .green: .green
      case .blue: .blue
      case nil: nil
      }
    self.init(kind: kind, points: mark.points, x: mark.x, y: mark.y, text: mark.text, color: color)
  }
}

extension Marking {
  init(_ marks: [Mark], turn: Int = 0) { self.init(marks.map(PageMark.init), turn: turn) }
}
