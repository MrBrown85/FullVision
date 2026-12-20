import FullVisionKit
import PencilKit

/// A page's lines as PencilKit's, and back. The web page keeps a line as places on the page, shares of its width and
/// height (shared/markup-draw.ts); here the page is always `width` wide, so a line is the same on every phone.
@MainActor struct PageDrawing {
  static let pen = 0.004, highlight = 0.03
  static let width = 1000.0
  let height: Double

  init(picture: CGSize) { height = Self.width * picture.height / max(1, picture.width) }

  static func color(_ ink: WorkMark.Ink) -> UIColor { UIColor(MarkedPage.color(ink.kit)) }

  static func ink(_ type: WorkMark.Kind, _ ink: WorkMark.Ink) -> PKInk {
    PKInk(type == .highlight ? .marker : .monoline, color: color(ink))
  }
  static func width(_ type: WorkMark.Kind) -> Double { width * (type == .highlight ? highlight : pen) }

  /// Each line is known again by its place in `marks`, kept as the day its path was made.
  func drawing(_ marks: [WorkMark]) -> PKDrawing {
    PKDrawing(
      strokes: marks.enumerated().compactMap { at, mark in
        guard mark.type == .pen || mark.type == .highlight, let places = mark.points, places.count > 1 else {
          return nil
        }
        let size = (mark.width ?? (mark.type == .highlight ? Self.highlight : Self.pen)) * Self.width
        let points = places.filter { $0.count == 2 }.map { pair in
          PKStrokePoint(
            location: CGPoint(x: pair[0] * Self.width, y: pair[1] * height), timeOffset: 0,
            size: CGSize(width: size, height: size), opacity: 1, force: 1, azimuth: 0, altitude: .pi / 2)
        }
        let day = Date(timeIntervalSinceReferenceDate: Double(at))
        let ink = Self.ink(mark.type, mark.color ?? (mark.type == .highlight ? .blue : .red))
        return PKStroke(ink: ink, path: PKStrokePath(controlPoints: points, creationDate: day))
      })
  }

  /// The lines now: one not touched is the very mark it was, so a save changes only what the teacher changed.
  func marks(_ drawing: PKDrawing, was: [WorkMark]) -> [WorkMark] {
    var kept: Set<Int> = []
    return drawing.strokes.compactMap { stroke in
      let day = stroke.path.creationDate.timeIntervalSinceReferenceDate
      if day >= 0, day < Double(was.count), stroke.transform.isIdentity, kept.insert(Int(day)).inserted {
        return was[Int(day)]
      }
      return mark(stroke)
    }
  }

  private func mark(_ stroke: PKStroke) -> WorkMark? {
    let type: WorkMark.Kind = stroke.ink.inkType == .marker ? .highlight : .pen
    var places = stroke.path.interpolatedPoints(by: .distance(5)).map { place($0.location.applying(stroke.transform)) }
    if let last = stroke.path.last { places.append(place(last.location.applying(stroke.transform))) }
    if places.count == 1 { places.append(places[0]) }
    guard places.count > 1 else { return nil }
    let width = type == .highlight ? Self.highlight : Self.pen
    return WorkMark(
      id: UUID().uuidString.lowercased(), type: type, color: ink(stroke.ink.color), width: width, points: places)
  }

  private func place(_ at: CGPoint) -> [Double] { [share(at.x / Self.width), share(at.y / height)] }
  private func share(_ value: Double) -> Double { (min(1, max(0, value)) * 10000).rounded() / 10000 }

  private func ink(_ color: UIColor) -> WorkMark.Ink {
    let one = parts(color)
    return WorkMark.Ink.allCases.min { far(one, parts(Self.color($0))) < far(one, parts(Self.color($1))) } ?? .red
  }
  private func parts(_ color: UIColor) -> [CGFloat] {
    var (red, green, blue, alpha) = (CGFloat(0), CGFloat(0), CGFloat(0), CGFloat(0))
    color.getRed(&red, green: &green, blue: &blue, alpha: &alpha)
    return [red, green, blue]
  }
  private func far(_ one: [CGFloat], _ two: [CGFloat]) -> CGFloat {
    zip(one, two).map { ($0 - $1) * ($0 - $1) }.reduce(0, +)
  }
}
