import CoreGraphics

/// One of the teacher's marks as it was made, in plain values: the students' app makes it from the server's, the
/// teacher's from its own. A place is a share of the page, from its top left.
public struct PageMark: Equatable, Sendable {
  public enum Kind: Equatable, Sendable { case pen, highlight, note, tick, cross }

  public let kind: Kind
  public let points: [[Double]]?
  public let x: Double?
  public let y: Double?
  public let text: String?
  public let color: Marking.Ink?

  public init(
    kind: Kind, points: [[Double]]? = nil, x: Double? = nil, y: Double? = nil, text: String? = nil,
    color: Marking.Ink? = nil
  ) {
    (self.kind, self.points, self.x, self.y, self.text, self.color) = (kind, points, x, y, text, color)
  }
}

/// The teacher's marks on one page, placed for the page as it is shown (s/work-marks.ts): lines and highlights, ticks
/// and crosses, and the notes numbered in order. A place is a share of the page from its top left; a mark with no place
/// on the page, or not one of the five kinds, is left out, as on the web page.
public struct Marking: Equatable, Sendable {
  public enum Ink: Equatable, Sendable { case red, green, blue }
  public struct Line: Equatable, Sendable {
    public let points: [CGPoint]
    public let ink: Ink
    public let highlight: Bool
  }
  public struct Sign: Equatable, Sendable {
    public let at: CGPoint
    public let ink: Ink
    public let tick: Bool
  }
  public struct Note: Equatable, Identifiable, Sendable {
    public let number: Int
    public let at: CGPoint
    public let text: String
    public var id: Int { number }
  }

  public private(set) var lines: [Line] = []
  public private(set) var signs: [Sign] = []
  public private(set) var notes: [Note] = []

  public var isEmpty: Bool { lines.isEmpty && signs.isEmpty && notes.isEmpty }

  /// `turn`: how far the picture is turned to show it, in degrees clockwise. The marks were made on the picture as
  /// it was taken, so each place turns with it.
  public init(_ marks: [PageMark], turn: Int = 0) {
    for mark in marks.prefix(500) {
      let ink = Self.ink(mark.color)
      switch mark.kind {
      case .pen, .highlight:
        let points = (mark.points ?? []).compactMap { pair in
          pair.count == 2 ? Self.place(pair[0], pair[1], turn) : nil
        }
        guard points.count >= 2, points.count == mark.points?.count else { continue }
        let highlight = mark.kind == .highlight
        lines.append(
          Line(points: points, ink: mark.color == nil ? (highlight ? .blue : .red) : ink, highlight: highlight))
      case .note:
        let text = (mark.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard let at = Self.place(mark.x, mark.y, turn), !text.isEmpty else { continue }
        notes.append(Note(number: notes.count + 1, at: at, text: String(text.prefix(500))))
      case .tick, .cross:
        guard let at = Self.place(mark.x, mark.y, turn) else { continue }
        let tick = mark.kind == .tick
        signs.append(Sign(at: at, ink: mark.color == nil ? (tick ? .green : .red) : ink, tick: tick))
      }
    }
  }

  private static func ink(_ color: Ink?) -> Ink { color ?? .red }

  /// A place on the picture as taken, where it lands once the picture is turned; nil when it is off the page.
  public static func place(_ x: Double?, _ y: Double?, _ turn: Int) -> CGPoint? {
    guard let x, let y, (0...1).contains(x), (0...1).contains(y) else { return nil }
    switch turn {
    case 90: return CGPoint(x: 1 - y, y: x)
    case 180: return CGPoint(x: 1 - x, y: 1 - y)
    case 270: return CGPoint(x: y, y: 1 - x)
    default: return CGPoint(x: x, y: y)
    }
  }
}
