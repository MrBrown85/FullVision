import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Where each day of a week is across the month. Weekends are narrower.
struct CalendarColumns {
  static let row: CGFloat = 24
  static let gap: CGFloat = 4
  static let head: CGFloat = 28
  private static let weekend: CGFloat = 96
  /// In a month under this wide.
  private static let (narrow, short): (CGFloat, CGFloat) = (1076, 56)
  let width: CGFloat

  private var weekend: CGFloat { min(width <= Self.narrow ? Self.short : Self.weekend, width / 7) }
  private var school: CGFloat { max(0, width - 2 * weekend) / 5 }

  /// The left edge of a column, 0 to 7.
  func left(_ column: Int) -> CGFloat {
    column == 0 ? 0 : column == 7 ? width : weekend + CGFloat(column - 1) * school
  }
  func wide(_ from: Int, _ to: Int) -> CGFloat { left(to + 1) - left(from) }
  func column(at x: CGFloat) -> Int? { (0..<7).first { x >= left($0) && x < left($0 + 1) } }

  static func height(_ week: Rules.CalendarWeek) -> CGFloat {
    head + CGFloat(week.rows) * (row + gap) + (week.more.isEmpty ? 8 : 28)
  }
  static func top(_ lane: Double) -> CGFloat { head + CGFloat(lane) * (row + gap) }
}

/// The six weeks. While a bar is dragged it shows where it would land, its old place stays outlined, and no other moves
/// (web/calendar/Grid.tsx).
struct CalendarGrid: View {
  static let space = "month"
  /// Under this a press is a click.
  static let far: CGFloat = 4

  let shown: Rules.CalendarShown
  let model: CalendarModel
  let focus: FocusState<CalendarFocus?>.Binding
  @State private var width: CGFloat = 0
  @State private var pointer = CGPoint.zero

  private static let names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
  private static let heading: CGFloat = 34

  var body: some View {
    let columns = CalendarColumns(width: width)
    VStack(spacing: 0) {
      ZStack(alignment: .topLeading) {
        ForEach(Array(Self.names.enumerated()), id: \.element) { at, name in
          Text(name).padding(.leading, Look.space2).frame(width: columns.wide(at, at), alignment: .leading)
            .offset(x: columns.left(at))
        }
      }
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(Look.text2)
      .frame(maxWidth: .infinity, minHeight: Self.heading, maxHeight: Self.heading, alignment: .leading)
      .accessibilityHidden(true)
      ForEach(shown.weeks, id: \.start) { week in
        (week.start == shown.weeks.first?.start ? Look.dividerMedium : Look.dividerSubtle).frame(height: 1)
        CalendarWeekPart(week: week, columns: columns, model: model, focus: focus, drags: drags)
      }
    }
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      width = $0
    }
    .clipShape(.rect(cornerRadius: Look.radiusXl))
    .onSurface(Look.radiusXl, Look.shadowSm)
    .overlay(alignment: .topLeading) { carried }
    .coordinateSpace(.named(Self.space))
  }

  /// What the pointer carries.
  @ViewBuilder private var carried: some View {
    if !shown.dragged.isEmpty {
      Text(shown.dragged)
        .font(.system(size: Look.textXs, weight: .semibold))
        .foregroundStyle(Look.surface)
        .padding(.horizontal, Look.space2)
        .padding(.vertical, Look.space1)
        .background(Look.text, in: .rect(cornerRadius: Look.radiusSm))
        .fixedSize()
        .offset(x: pointer.x + 12, y: pointer.y + 16)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
  }

  /// The day at a point of the month. Nil outside it.
  private func day(at point: CGPoint) -> Int? {
    guard let column = CalendarColumns(width: width).column(at: point.x) else { return nil }
    var top = Self.heading
    for week in shown.weeks {
      let height = CalendarColumns.height(week) + 1
      if point.y >= top, point.y < top + height { return Int(week.start) + column }
      top += height
    }
    return nil
  }

  /// A drag of a bar or one of its handles, or with no piece over empty days. Letting go outside the month changes
  /// nothing.
  private func drags(_ piece: CalendarDragged?) -> AnyGesture<Void> {
    AnyGesture(
      DragGesture(minimumDistance: Self.far, coordinateSpace: .named(Self.space))
        .onChanged { move in
          pointer = move.location
          guard let from = day(at: move.startLocation), let to = day(at: move.location) else { return model.drag(nil) }
          guard let piece else { return model.drag(.days(from: min(from, to), to: max(from, to))) }
          // The open end of a bar with no due date is given one: the day under the pointer.
          let by = piece.kind == .setDue ? to - piece.assigned : to - from
          model.drag(.piece(piece.id, piece.kind, by: by))
        }
        .onEnded { _ in model.drop() }
        .map { _ in })
  }
}

/// What is dragged on the month.
struct CalendarDragged {
  let id: Door.AssessmentId
  let kind: Rules.MoveKind
  /// The day it was assigned, which a first due date is counted from.
  var assigned = 0
}

/// A week: its days behind, and its bars over them.
private struct CalendarWeekPart: View {
  let week: Rules.CalendarWeek
  let columns: CalendarColumns
  let model: CalendarModel
  let focus: FocusState<CalendarFocus?>.Binding
  let drags: (CalendarDragged?) -> AnyGesture<Void>

  var body: some View {
    ZStack(alignment: .topLeading) {
      days
      if let ghost = week.ghost { outline(ghost) }
      ForEach(week.bars) { bar in
        CalendarBarPart(bar: bar, columns: columns, model: model, focus: focus, drags: drags)
          .offset(x: columns.left(Int(bar.from)), y: CalendarColumns.top(bar.lane))
          .zIndex(bar.isLifted ? 5 : bar.isSelected ? 2 : 1)
      }
      if let track = week.track { trackLine(track).zIndex(4) }
      if !week.more.isEmpty {
        CalendarMore(words: week.more) { model.toggle(week.start) }
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
          .padding(.trailing, Look.space2)
          .padding(.bottom, Look.space1)
          .zIndex(3)
      }
    }
    .frame(maxWidth: .infinity, alignment: .topLeading)
    .frame(height: CalendarColumns.height(week))
  }

  private var days: some View {
    HStack(spacing: 0) {
      ForEach(Array(week.days.enumerated()), id: \.element.day) { at, day in
        CalendarDayPart(day: day, isDrawn: isDrawn(day), model: model).frame(width: columns.wide(at, at))
      }
    }
    .contentShape(.rect)
    .onTapGesture { model.select(nil) }
    .gesture(drags(nil))
  }

  private func isDrawn(_ day: Rules.CalendarDay) -> Bool {
    if case .days(let from, let to) = model.drag { Int(day.day) >= from && Int(day.day) <= to } else { false }
  }

  private func outline(_ line: Rules.CalendarLine) -> some View {
    RoundedRectangle(cornerRadius: Look.radiusSm)
      .strokeBorder(BarColour(line.colour).edge, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
      .frame(width: columns.wide(Int(line.from), Int(line.to)), height: CalendarColumns.row)
      .offset(x: columns.left(Int(line.from)), y: CalendarColumns.top(line.lane))
      .allowsHitTesting(false)
  }

  /// A dashed line to the real last day of long late work, with its handle at the end.
  private func trackLine(_ line: Rules.CalendarLine) -> some View {
    let wide = columns.wide(Int(line.from), Int(line.to))
    return ZStack(alignment: .bottomLeading) {
      Path {
        $0.move(to: CGPoint(x: 0, y: CalendarColumns.row - 1))
        $0.addLine(to: CGPoint(x: wide, y: CalendarColumns.row - 1))
      }
      .stroke(BarColour(line.colour).ink, style: StrokeStyle(lineWidth: 2, dash: [4, 3]))
      .allowsHitTesting(false)
      if let id = model.selected {
        ForEach(line.handles, id: \.kind) { handle in
          CalendarHandlePart(
            handle: handle, piece: CalendarDragged(id: id, kind: handle.kind), model: model, focus: focus,
            drags: drags
          )
          .offset(x: columns.left(Int(handle.column) + 1) - columns.left(Int(line.from)) - 12)
        }
      }
    }
    .frame(width: wide, height: CalendarColumns.row, alignment: .bottomLeading)
    .offset(x: columns.left(Int(line.from)), y: CalendarColumns.top(line.lane))
  }
}

/// A day. A school day's number is a button that opens its menu, as a right-click on its empty part does.
private struct CalendarDayPart: View {
  let day: Rules.CalendarDay
  let isDrawn: Bool
  let model: CalendarModel

  var body: some View {
    HStack(alignment: .top, spacing: Look.space1) {
      if day.isWeekend {
        number.accessibilityLabel(day.spoken)
      } else {
        LiveCell(name: day.spoken, value: "") {
          HouseMenu {
            lines
          } label: {
            numberToPress.modifier(LitUnder(radius: Look.radiusXl))
          }
          .menuKind(.bare).menuIndicator(.hidden)
          .accessibilityLabel(day.spoken)
        } rest: {
          numberToPress
        }
        .fixedSize()
      }
      if day.isNoSchool { Text(Labels.noSchool) }
      if !day.termEnds.isEmpty { Text(day.termEnds).help(day.termEnds) }
      Spacer(minLength: 0)
    }
    .font(.system(size: Look.textXs, weight: .semibold))
    .lineLimit(1)
    .foregroundStyle(day.isOutside ? Look.text2 : Look.text)
    .padding(.horizontal, Look.space2)
    .padding(.vertical, Look.space1)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(isDrawn ? Look.activeLight : day.isNoSchool ? Look.segTrack : day.isWeekend ? Look.bg : .clear)
    .overlay(alignment: .trailing) {
      // The last day of a term has a line of its own.
      if day.termEnds.isEmpty { Look.dividerSubtle.frame(width: 1) } else { Look.text2.frame(width: 2) }
    }
    .contentShape(.rect)
    .contextMenu { if !day.isWeekend { lines } }
  }

  @ViewBuilder private var lines: some View {
    Button(day.isNoSchool ? Labels.schoolThisDay : Labels.noSchoolThisDay) { model.pressNoSchool(day) }
    Button(Labels.newThisDay) { model.makeNew(from: Int(day.day), to: Int(day.day)) }
  }

  /// The whole corner of the day answers, not only the digits.
  private var numberToPress: some View {
    number.frame(minWidth: 40, minHeight: 24, alignment: .leading).contentShape(.rect)
      .padding(.vertical, -2)
  }

  private var number: some View {
    Text(day.number)
      .foregroundStyle(day.isToday ? Look.onFill : day.isOutside ? Look.text2 : Look.text)
      .padding(.horizontal, day.isToday ? Look.space2 : Look.space1)
      .frame(minWidth: 20, minHeight: 20)
      .background(day.isToday ? Look.activeFill : .clear, in: .capsule)
      .fixedSize()
  }
}

/// "+ 29 More", on the corner of its week.
private struct CalendarMore: View {
  let words: String
  let press: () -> Void
  @State private var isOver = false

  var body: some View {
    Button(action: press) {
      Text(words)
        .font(.system(size: Look.textXs, weight: .semibold))
        .foregroundStyle(Look.link)
        .padding(.horizontal, Look.space2)
        .frame(height: 24)
        .background(isOver ? Look.bg : Look.surface, in: .rect(cornerRadius: Look.radiusSm))
    }
    .buttonStyle(.bare)
    .onHover { isOver = $0 }
  }
}
