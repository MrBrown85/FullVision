import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// A module's colour on the month: its edge, its tint, the stripes of late work, and what can be read on them. '' is grey.
struct BarColour {
  let edge: Color
  let tint: Color
  let stripe: Color
  let ink: Color

  init(_ css: String) {
    let own = Look.given(css).map { Color(nsColor: $0) } ?? Look.text3.mix(with: Look.surface, by: 0.4)
    edge = own
    tint = own.mix(with: Look.surface, by: 0.76)
    stripe = own.mix(with: Look.surface, by: 0.91)
    ink = own.mix(with: Look.text, by: 0.35)
  }
}

/// Late work.
struct Stripes: View {
  let colour: BarColour

  var body: some View {
    Canvas { canvas, size in
      canvas.fill(Path(CGRect(origin: .zero, size: size)), with: .color(colour.stripe))
      var lines = Path()
      for x in stride(from: -size.height, to: size.width, by: 11.3) {
        lines.move(to: CGPoint(x: x, y: size.height))
        lines.addLine(to: CGPoint(x: x + size.height, y: 0))
      }
      canvas.stroke(lines, with: .color(colour.tint), lineWidth: 4)
      let foot = CGRect(x: 0, y: size.height - 2, width: size.width, height: 2)
      canvas.fill(Path(foot), with: .color(colour.ink))
    }
  }
}

/// One piece in one week: a button that selects it, and drags to move every date. Selected, it has handles
/// (web/calendar/Bar.tsx).
struct CalendarBarPart: View {
  let bar: Rules.CalendarBar
  let columns: CalendarColumns
  let model: CalendarModel
  let focus: FocusState<CalendarFocus?>.Binding
  let drags: (CalendarDragged?) -> AnyGesture<Void>
  @State private var menu: Rules.CalendarMenu?
  @State private var isOver = false

  private var from: Int { Int(bar.from) }
  private var wide: CGFloat { columns.wide(from, Int(bar.to)) }

  var body: some View {
    let (colour, shape) = (BarColour(bar.colour), shape)
    ZStack(alignment: .topLeading) {
      ZStack(alignment: .leading) {
        parts(colour)
        title
        if bar.isStart { colour.edge.frame(width: 3) }
        if bar.end == .open {
          Path {
            $0.move(to: CGPoint(x: wide - 5, y: 0))
            $0.addLine(to: CGPoint(x: wide - 5, y: CalendarColumns.row))
          }
          .stroke(colour.edge, style: StrokeStyle(lineWidth: 2, dash: [3, 3]))
        }
      }
      .frame(width: wide - margins, height: CalendarColumns.row, alignment: .leading)
      .clipShape(shape)
      .brightness(isOver ? -0.03 : 0)
      .overlay { if bar.isSelected || bar.isLifted { shape.inset(by: -1).stroke(Look.active, lineWidth: 2) } }
      .shaded(bar.isLifted ? Look.shadowMd : [])
      .padding(.leading, bar.isStart ? 2 : 0)
      .contentShape(.rect)
      .onTapGesture {
        model.select(bar.id)
        focus.wrappedValue = .bar(bar.id)
      }
      .gesture(drags(CalendarDragged(id: bar.id, kind: .move)))
      .focusable()
      .focused(focus, equals: .bar(bar.id))
      .onKeyPress(keys: [.return, .space], phases: .down) { _ in
        model.select(bar.id)
        return .handled
      }
      .contextMenu { BarMenuLines(id: bar.id, menu: menu, model: model) }
      .onHover {
        isOver = $0
        if $0 { Task { menu = await model.menu(bar.id) } }
      }
      .help(bar.tip)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(bar.spoken)
      .accessibilityAddTraits(bar.isSelected ? [.isButton, .isSelected] : .isButton)
      .accessibilityAction { model.select(bar.id) }
      ForEach(bar.handles, id: \.kind, content: handle)
    }
  }

  private var margins: CGFloat { (bar.isStart ? 2 : 0) + (bar.end == .none ? 0 : 2) }

  private var shape: UnevenRoundedRectangle {
    let (start, end) = (bar.isStart ? Look.radiusSm : 0, bar.end == .round ? Look.radiusSm : 0)
    return UnevenRoundedRectangle(
      topLeadingRadius: start, bottomLeadingRadius: start, bottomTrailingRadius: end, topTrailingRadius: end)
  }

  private func parts(_ colour: BarColour) -> some View {
    ZStack(alignment: .leading) {
      ForEach(bar.parts, id: \.kind) { part in
        Group {
          switch part.kind {
          case .due: colour.tint
          case .late: Stripes(colour: colour)
          case .fade: Stripes(colour: colour).mask(fade(from: .black, to: .clear))
          case .last: Stripes(colour: colour).mask(fade(from: .clear, to: .black))
          }
        }
        .frame(width: columns.wide(Int(part.from), Int(part.to)))
        .offset(x: columns.left(Int(part.from)) - columns.left(from))
      }
    }
    .frame(height: CalendarColumns.row)
  }

  private func fade(from: Color, to: Color) -> LinearGradient {
    LinearGradient(colors: [from, to], startPoint: .leading, endPoint: .trailing)
  }

  private var title: some View {
    HStack(spacing: Look.space1) {
      if bar.isDraft {
        Text(Labels.draft).bold().padding(.horizontal, Look.space2)
          .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.text2, style: Look.draftLine) }
      }
      Text(bar.title).lineLimit(1)
    }
    .font(.system(size: Look.textXs, weight: .semibold))
    .foregroundStyle(Look.text)
    // Past the line at its start.
    .padding(.leading, bar.isStart ? Look.space2 + 3 : Look.space2)
    .padding(.trailing, Look.space2)
  }

  private func handle(_ handle: Rules.CalendarHandle) -> some View {
    let isLeft = handle.kind == .assigned
    let edge = columns.left(Int(handle.column) + (isLeft ? 0 : 1)) - columns.left(from)
    return CalendarHandlePart(
      handle: handle,
      piece: CalendarDragged(id: bar.id, kind: handle.kind, assigned: Int(model.shown?.fields?.assignedDay ?? 0)),
      model: model, focus: focus, drags: drags
    )
    .offset(x: edge - 12)
  }
}

/// It moves one date: by dragging it, or a day at a time with ← and →, and it keeps the keyboard.
struct CalendarHandlePart: View {
  let handle: Rules.CalendarHandle
  let piece: CalendarDragged
  let model: CalendarModel
  let focus: FocusState<CalendarFocus?>.Binding
  let drags: (CalendarDragged?) -> AnyGesture<Void>
  @State private var isOver = false

  var body: some View {
    let isLit = isOver || focus.wrappedValue == .handle(handle.kind)
    Circle()
      .fill(isLit ? Look.active : Look.surface)
      .strokeBorder(Look.active, lineWidth: 2)
      .frame(width: 12, height: 12)
      .frame(width: 24, height: 24)
      .contentShape(.circle)
      .overlay(alignment: .top) {
        if isLit {
          Text(handle.words)
            .font(.system(size: Look.textXs, weight: .semibold))
            .foregroundStyle(Look.surface)
            .padding(.horizontal, Look.space2)
            .padding(.vertical, Look.space1)
            .background(Look.text, in: .rect(cornerRadius: Look.radiusSm))
            .fixedSize()
            .offset(y: 28)
            .allowsHitTesting(false)
        }
      }
      .pointerStyle(.frameResize(position: .trailing))
      .onHover { isOver = $0 }
      .gesture(drags(piece))
      .focusable()
      .focused(focus, equals: .handle(handle.kind))
      .onKeyPress(keys: [.leftArrow, .rightArrow]) { press in
        let by = press.key == .leftArrow ? -1 : 1
        // From nowhere, → is the day after it was assigned, and ← that day itself.
        model.move(piece.id, handle.kind, by: handle.kind == .setDue ? max(0, by) : by)
        return .handled
      }
      .zIndex(6)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(handle.spoken)
      .accessibilityAddTraits(.isButton)
  }
}
