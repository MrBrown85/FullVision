import AppKit
import TeacherKit

/// The names down the left of the grid, each with its Overall, and Class Average under the last.
@MainActor
enum GridNames {
  private static let lead: CGFloat = 12
  private static let trail: CGFloat = 14
  private static let average = Ink.Pen(size: Look.textSm, weight: .bold)

  static func draw(_ shown: GridShown, _ marks: GridMarks, in bounds: NSRect, dirty: NSRect) {
    let layout = shown.layout
    Ink.fill(dirty, Ink.colour(Look.bg))
    for row in layout.rows(from: dirty.minY, to: dirty.maxY) {
      let box = NSRect(x: 0, y: CGFloat(row) * layout.row, width: bounds.width - 2, height: layout.row)
      if row == layout.rows {
        drawAverage(shown.sheet.classOverall, in: box, isTall: !layout.isScores)
      } else {
        draw(shown.sheet.rows[row], row, marks, in: box, isTall: !layout.isScores)
      }
    }
    // The line beside the names, one for the whole column.
    Ink.fill(NSRect(x: bounds.maxX - 2, y: dirty.minY, width: 2, height: dirty.height), Ink.colour(Look.border))
  }

  private static func draw(_ row: Rules.SheetRow, _ at: Int, _ marks: GridMarks, in box: NSRect, isTall: Bool) {
    if marks.hoverRow == at {
      Ink.fill(box, Ink.colour(Look.activeLight))
    } else if at % 2 == 1 {
      Ink.fill(box, Ink.colour(Look.rowAlt))
    }
    Ink.fill(NSRect(x: box.minX, y: box.maxY - 0.5, width: box.width, height: 0.5), Ink.colour(Look.dividerSubtle))
    let grade = drawGrade(row.overall.grades, word: row.overall.word, in: box, isTall: isTall)
    var room = nameRoom(in: box, grade: grade)
    let tags = row.student.designations.map(\.code)
    let tagsWide = tags.reduce(0) { $0 + Ink.width($1, GridMeasure.tag) + GridMeasure.tagRoom }
    let name = Ink.words(row.student.name, GridMeasure.name, Ink.colour(Look.text))
    room.size.width = max(0, room.width - tagsWide)
    Ink.lead(name, in: room)
    var x = room.minX + min(room.width, name.size().width.rounded(.up))
    for tag in tags {
      let look = Ink.Pill(
        pen: GridMeasure.tag, fill: Ink.colour(Look.overlayHover), words: Ink.colour(Look.text3), sides: 4,
        height: 14, radius: 3)
      let size = Ink.pill(tag, at: NSPoint(x: x + 4, y: box.midY - 7), look)
      x += 4 + size.width
    }
    if marks.place.map({ Int($0.row) == at && Int($0.column) == GridLayout.name }) == true {
      Ink.outline(box, Ink.colour(Look.active))
    }
  }

  /// The room a name has: between the row's left side and its grade.
  static func nameRoom(in box: NSRect, grade: CGFloat) -> NSRect {
    NSRect(x: box.minX + lead, y: box.minY, width: box.width - lead - trail - grade - 8, height: box.height)
  }

  /// A grade at the right of its row: a line for each one the class shows, or the level's word under it. Gives back
  /// its width.
  @discardableResult
  private static func drawGrade(_ grades: [Door.Shown], word: String, in box: NSRect, isTall: Bool) -> CGFloat {
    let pen = GridMeasure.grade(isTall: isTall)
    guard !grades.isEmpty else {
      let dash = Ink.words("—", pen, Ink.colour(Look.text3))
      let wide = dash.size().width
      Ink.centre(dash, in: NSRect(x: box.maxX - trail - wide, y: box.minY, width: wide, height: box.height))
      return wide
    }
    var lines = grades.map { Ink.words($0.text, pen, Ink.level($0.level)) }
    if !word.isEmpty { lines.append(Ink.words(word, GridMeasure.word, Ink.level(grades[0].level))) }
    let high = (pen.size * (isTall ? 1.5 : 1.2)).rounded(.up)
    let wide = lines.map { $0.size().width.rounded(.up) }.max() ?? 0
    var y = box.midY - high * CGFloat(lines.count) / 2
    for line in lines {
      let size = line.size()
      line.draw(at: NSPoint(x: box.maxX - trail - size.width, y: y + (high - size.height) / 2))
      y += high
    }
    return wide
  }

  private static func drawAverage(_ overall: Door.Shown, in box: NSRect, isTall: Bool) {
    Ink.fill(NSRect(x: box.minX, y: box.minY, width: box.width, height: 1), Ink.colour(Look.border))
    Ink.fill(NSRect(x: box.minX, y: box.maxY - 0.5, width: box.width, height: 0.5), Ink.colour(Look.dividerSubtle))
    let grade = drawGrade(overall.text.isEmpty ? [] : [overall], word: "", in: box, isTall: isTall)
    let words = Ink.words(Rules.GradebookLabels.classAverage, average, Ink.colour(Look.text2))
    Ink.lead(words, in: nameRoom(in: box, grade: grade))
  }

  /// Under a name's left end: where its menu opens from the keyboard.
  static func under(_ row: Int, _ layout: GridLayout) -> NSPoint {
    NSPoint(x: lead, y: CGFloat(row + 1) * layout.row)
  }

  /// Whether a point in a student's row is on their name itself, which opens their menu.
  static func isOnName(_ point: NSPoint, _ row: Rules.SheetRow, in box: NSRect) -> Bool {
    let tags = row.student.designations.reduce(0) { $0 + Ink.width($1.code, GridMeasure.tag) + GridMeasure.tagRoom }
    let wide = Ink.width(row.student.name, GridMeasure.name) + tags
    return point.x >= box.minX + lead && point.x <= box.minX + lead + wide
  }
}
