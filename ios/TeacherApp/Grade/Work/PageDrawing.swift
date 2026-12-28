import FullVisionKit
import PencilKit
import TeacherKit

/// A page's lines as PencilKit's, and back. The web page keeps a line as places on the page, shares of its width and
/// height (shared/markup-draw.ts); here the page is always `width` wide, so a line is the same on every phone.
@MainActor struct PageDrawing {
  static let pen = 0.004, highlight = 0.03
  static let width = 1000.0
  let height: Double

  init(picture: CGSize) { height = Self.width * picture.height / max(1, picture.width) }

  static func color(_ ink: Door.Ink) -> UIColor { UIColor(MarkedPage.color(ink.kit)) }

  static func ink(_ type: Rules.PhoneMarkKind, _ ink: Door.Ink) -> PKInk {
    PKInk(type == .highlight ? .marker : .monoline, color: color(ink))
  }
  static func width(_ type: Rules.PhoneMarkKind) -> Double { width * (type == .highlight ? highlight : pen) }

  /// Each line is known again by its place in `marks`, kept as the day its path was made.
  func drawing(_ marks: [Rules.PhonePageMark]) -> PKDrawing {
    PKDrawing(
      strokes: marks.enumerated().compactMap { at, mark in
        guard mark.isLine, mark.points.count > 1 else { return nil }
        let size = mark.width * Self.width
        let points = mark.points.map { place in
          PKStrokePoint(
            location: CGPoint(x: place.x * Self.width, y: place.y * height), timeOffset: 0,
            size: CGSize(width: size, height: size), opacity: 1, force: 1, azimuth: 0, altitude: .pi / 2)
        }
        let day = Date(timeIntervalSinceReferenceDate: Double(at))
        return PKStroke(
          ink: Self.ink(mark.kind, mark.ink), path: PKStrokePath(controlPoints: points, creationDate: day))
      })
  }

  /// The lines now: one not touched is the very mark it was, so a save changes only what the teacher changed.
  func marks(_ drawing: PKDrawing, was: [Rules.PhonePageMark]) -> [Rules.PhonePageMark] {
    var kept: Set<Int> = []
    return drawing.strokes.compactMap { stroke in
      let day = stroke.path.creationDate.timeIntervalSinceReferenceDate
      if day >= 0, day < Double(was.count), stroke.transform.isIdentity, kept.insert(Int(day)).inserted {
        return was[Int(day)]
      }
      return mark(stroke)
    }
  }

  private func mark(_ stroke: PKStroke) -> Rules.PhonePageMark? {
    let kind: Rules.PhoneMarkKind = stroke.ink.inkType == .marker ? .highlight : .pen
    var places = stroke.path.interpolatedPoints(by: .distance(5)).map { place($0.location.applying(stroke.transform)) }
    if let last = stroke.path.last { places.append(place(last.location.applying(stroke.transform))) }
    if places.count == 1 { places.append(places[0]) }
    guard places.count > 1 else { return nil }
    let width = kind == .highlight ? Self.highlight : Self.pen
    return Rules.PhonePageMark(
      id: .new(), kind: kind, ink: ink(stroke.ink.color), width: width, points: places, text: "")
  }

  private func place(_ at: CGPoint) -> Door.PagePoint {
    Door.PagePoint(x: share(at.x / Self.width), y: share(at.y / height))
  }
  private func share(_ value: Double) -> Double { (min(1, max(0, value)) * 10000).rounded() / 10000 }

  private func ink(_ color: UIColor) -> Door.Ink {
    let one = parts(color)
    return Door.Ink.allCases.min { far(one, parts(Self.color($0))) < far(one, parts(Self.color($1))) } ?? .red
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
