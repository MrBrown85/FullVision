import AppKit
import SwiftUI
import TeacherKit

/// One of the web's own line drawings, in the colour of the words beside it. It says nothing to VoiceOver.
struct Drawing: View {
  /// What is inside the drawing's `<svg>`.
  let shape: String
  let size: CGFloat
  /// The square it is drawn on.
  let on: CGFloat
  let line: CGFloat

  init(_ shape: String, size: CGFloat, on: CGFloat = 16, line: CGFloat = 1.5) {
    (self.shape, self.size, self.on, self.line) = (shape, size, on, line)
  }

  /// Each is read once.
  @MainActor private static var read: [String: NSImage] = [:]

  var body: some View {
    picture.frame(width: size, height: size).accessibilityHidden(true)
  }

  /// For among words.
  @MainActor var picture: Image { Image(nsImage: image).renderingMode(.template) }

  @MainActor private var image: NSImage {
    let key = "\(size) \(on) \(line) \(shape)"
    if let image = Self.read[key] { return image }
    let svg = """
      <svg xmlns="http://www.w3.org/2000/svg" width="\(size)" height="\(size)" viewBox="0 0 \(on) \(on)" fill="none" \
      stroke="#000" stroke-width="\(line)" stroke-linecap="round" stroke-linejoin="round">\(shape)</svg>
      """
    let image = NSImage(data: Data(svg.utf8)) ?? NSImage()
    image.isTemplate = true
    Self.read[key] = image
    return image
  }
}

/// ui/Icon.tsx.
extension Drawing {
  static var again: Drawing { path("M21 12a9 9 0 1 1-3-6.7 M21 4v5h-5", 14, on: 24, line: 2) }
  static var book: Drawing {
    path(
      "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5", 14, on: 24,
      line: 2)
  }
  static var copy: Drawing {
    Drawing(
      """
      <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5"/>\
      <path d="M10.5 5.5V3a1.5 1.5 0 0 0-1.5-1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h2.5"/>
      """, size: 14)
  }
  static var next: Drawing { path("M9 18l6-6-6-6", 12, on: 24, line: 2.8) }
  /// What opens a list, and what folds a part of a page.
  static var chevron: Drawing { path("M2 3.5l3 3 3-3", 10, on: 10) }
  static var chevronSmall: Drawing { path("M2.5 4l2.5 2.5L7.5 4", 10, on: 10, line: 1.3) }

  private static func path(_ d: String, _ size: CGFloat, on: CGFloat = 16, line: CGFloat = 1.5) -> Drawing {
    Drawing("<path d=\"\(d)\"/>", size: size, on: on, line: line)
  }
}

/// A part of a report, as the panel draws it (features/print-reports/web/PartIcon.tsx).
extension Drawing {
  init(_ part: Rules.PartKey) { self.init(Self.shape(of: part), size: 13) }

  init(_ part: Rules.FeedbackKey) {
    let inside =
      switch part {
      case .rubrics: Self.square + "<path d=\"M2.5 8h11M6.2 3v10M9.8 3v10\"/>"
      case .comments: Self.said + "<path d=\"M5.5 6.5h5\"/>"
      case .observations: Self.page + "<path d=\"M6 6h4M6 9h4\"/>"
      }
    self.init(inside, size: 13)
  }

  private static let square = "<rect x=\"2.5\" y=\"3\" width=\"11\" height=\"10\" rx=\"1.5\"/>"
  private static let ring = "<circle cx=\"8\" cy=\"8\" r=\"5.5\"/>"
  private static let said = "<path d=\"M3 3.5h10v7H7.5L4.5 13v-2.5H3z\"/>"
  private static let pencil = "<path d=\"M3 13l1-3 7-7 2 2-7 7z\"/>"
  private static let page = "<rect x=\"3.5\" y=\"2.5\" width=\"9\" height=\"11\" rx=\"1.5\"/>"

  private static func shape(of part: Rules.PartKey) -> String {
    switch part {
    case .header: square + "<path d=\"M2.5 6.5h11\"/>"
    case .proficiency: "<path d=\"M3 5h3M3 8h3M3 11h3M9 5h3M9 8h1M9 11h3\"/>"
    case .legend: [4, 8, 12].map { "<circle cx=\"\($0)\" cy=\"8\" r=\"1.4\"/>" }.joined()
    case .assessments: "<path d=\"M3 4h10M3 8h10M3 12h10\"/>"
    case .categorySummary: square + "<path d=\"M2.5 7h11M7 3v10\"/>"
    case .courseGrade: ring + "<circle cx=\"8\" cy=\"8\" r=\"2\"/>"
    case .termAttendance: square + "<path d=\"M2.5 6.5h11M5.5 2v3M10.5 2v3\"/>"
    case .progress: "<path d=\"M2.5 12l3.5-3.5 2.5 2 5-5.5\"/>"
    case .nextSteps: "<path d=\"M3 8h9M9 4.5L12.5 8 9 11.5\"/>"
    case .teacherNarrative: said
    case .selfAssessment:
      "<path d=\"M8 3a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM3.5 13.5c.8-2.6 2.5-3.8 4.5-3.8s3.7 1.2 4.5 3.8\"/>"
    case .learnerDimensions: ring + "<path d=\"M8 5v3l2 1.5\"/>"
    case .studentReflectionLearning, .studentReflectionHabits: pencil
    case .textBlock: "<path d=\"M3.5 4h9M8 4v9\"/>"
    case .studentPage: page + "<path d=\"M5.5 6h5M5.5 9h3\"/>"
    case .parentResponse: "<path d=\"M2.5 9.5h11M3.5 3h9v4h-9zM4 12h8\"/>"
    }
  }
}

/// A box of Write Comments (features/reporting/web/BoxHead.tsx).
extension Drawing {
  init(_ box: Rules.BoxKey) { self.init("<path d=\"\(Self.glyph(of: box))\"/>", size: 13, line: 2) }

  /// The arrow of a box that opens.
  static var opens: Drawing { path("M4 6l4 4 4-4", 12, line: 2) }

  private static func glyph(of box: Rules.BoxKey) -> String {
    switch box {
    case .grade: "M3.5 13V9.5M8 13V6M12.5 13V3"
    case .best: "M8 2.2l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.4l-3.6 1.9.7-4L2.2 6.5l4-.6z"
    case .strength: "M3 8.5l3.2 3.2L13 4.8"
    case .habits: "M8 2.4a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 1 0 0-11.2M8 4.8V8l2.2 1.6"
    case .attendance: "M3 4h10v9H3zM3 7h10M5.5 2.5v3M10.5 2.5v3"
    case .voice: "M2.8 3.5h10.4v7H7.4L4.4 13v-2.5H2.8z"
    case .observations:
      "M2 8s2.2-4 6-4 6 4 6 4-2.2 4-6 4-6-4-6-4zM8 6.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2"
    case .missing: "M4 2.5h5.5l3 3v8H4zM9.5 2.5v3h3"
    case .next: "M3 8h10M9 4l4 4-4 4"
    case .class: "M4 14V2.5M4 3h8l-2 3 2 3H4"
    case .yours: "M3 13l.6-2.8L10.8 3 13 5.2l-7.2 7.2z"
    }
  }
}
