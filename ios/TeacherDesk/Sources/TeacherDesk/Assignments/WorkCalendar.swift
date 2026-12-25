import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// A month of the class's assessments, each a bar from the day it is assigned to the day it is due
/// (web/calendar/Calendar.tsx).
struct WorkCalendar: View {
  let page: AssignmentsModel
  @State private var model: CalendarModel
  @FocusState private var focus: CalendarFocus?

  init(model page: AssignmentsModel) {
    self.page = page
    _model = State(initialValue: CalendarModel(page))
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if let shown = model.shown {
        // It stays in sight while the month scrolls.
        CalendarTop(shown: shown, model: model, focus: $focus).padding(Look.space3)
        ScrollView {
          VStack(alignment: .leading, spacing: Look.space3) {
            CalendarGrid(shown: shown, model: model, focus: $focus)
            CalendarFoot(shown: shown, model: model)
          }
          .padding(.horizontal, Look.space3)
          .padding(.bottom, Look.space6)
        }
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .task(id: model.readFor) { await model.read() }
    .task(id: page.desk.version) { await model.look(isOpening: false) }
    .task { await model.look(isOpening: true) }
    .onChange(of: model.focus) {
      guard let next = model.focus else { return }
      focus = next
      model.focus = nil
    }
    .onExitCommand { model.letGo() }
    .modifier(TakesUndo(last: model.made.last?.change, undo: model.made.isEmpty ? nil : { model.undo() }))
  }
}

/// The month and the ways past it, then what was last done with its Undo, or the selected bar's fields.
private struct CalendarTop: View {
  let shown: Rules.CalendarShown
  let model: CalendarModel
  let focus: FocusState<CalendarFocus?>.Binding

  var body: some View {
    HStack(spacing: Look.space2) {
      arrow("‹", shown.previous, by: -1)
      Text(shown.name)
        .font(.system(size: Look.textLg, weight: .bold))
        .frame(minWidth: 160)
        .accessibilityAddTraits(.isHeader)
        .spoken(shown.name)
      arrow("›", shown.next, by: 1)
      Button(Labels.today) { model.goToday() }.buttonStyle(.tinted).focused(focus, equals: .today)
      if shown.fields == nil, !model.words.isEmpty { Text(model.words).lineLimit(1) }
      if !model.made.isEmpty {
        Button {
          model.undo()
        } label: {
          Image(systemName: "arrow.uturn.backward")
          if shown.fields == nil { Text(Shared.undo) }
        }
        .buttonStyle(.tinted).help(model.words).accessibilityLabel(Shared.undo)
      }
      if let fields = shown.fields {
        CalendarFieldsPart(fields: fields, model: model).id(fields.id)
      } else {
        Spacer(minLength: 0)
      }
    }
    .frame(minHeight: Look.controlH)
    .font(.system(size: Look.textSm))
    .spoken(model.words.isEmpty ? nil : model.words)
  }

  private func arrow(_ mark: String, _ name: String, by months: Int) -> some View {
    CalendarFilled(name: name) {
      model.go(by: months)
    } mark: {
      Text(verbatim: mark).font(.system(size: Look.textXl))
    }
  }
}

/// The selected bar's dates, to type what a drag would do.
private struct CalendarFieldsPart: View {
  let fields: Rules.CalendarFields
  let model: CalendarModel

  var body: some View {
    HStack(spacing: Look.space3) {
      Text(fields.title).fontWeight(.semibold).lineLimit(1).frame(
        minWidth: 120, maxWidth: .infinity, alignment: .leading
      )
      .help(fields.title)
      named(Labels.assigned) {
        DayBox(name: Labels.assigned, day: fields.assigned) { model.type($0, in: .assigned, of: fields.id) }
      }
      named(Labels.due) {
        DayBox(name: Labels.due, day: fields.due, first: fields.assigned, canClear: true) {
          model.type($0, in: .due, of: fields.id)
        }
      }
      if fields.hasLate { late }
      Button(Labels.open) { model.choose("open", on: fields.id) }.buttonStyle(.tinted)
      BarMenu(id: fields.id, title: fields.title, model: model)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.selected)
  }

  private func named(_ name: String, @ViewBuilder _ box: () -> some View) -> some View {
    HStack(spacing: Look.space2) {
      Text(name).foregroundStyle(Look.text2)
      box()
    }
  }

  /// Until a Day… saves nothing until a day is given.
  private var late: some View {
    named(Labels.lateWork) {
      HouseMenu(fields.late == "until" ? Labels.until : fields.lateWords) {
        ForEach(fields.lateChoices) { choice in
          Toggle(
            choice.name,
            isOn: Binding {
              choice.id == fields.late
            } set: { _ in
              if choice.id == "until", fields.until.isEmpty {
                model.givesUntil = fields.id
              } else {
                model.choose("late:\(choice.id)", on: fields.id)
              }
            })
        }
      }
      .fixedSize()
      if model.givesUntil == fields.id {
        GiveDay(name: Labels.lastDay, first: fields.due) {
          model.givesUntil = nil
          if let day = $0 { model.type(day, in: .until, of: fields.id) }
        }
      } else if fields.late == "until" {
        DayBox(name: Labels.lastDay, day: fields.until) { model.type($0, in: .until, of: fields.id) }
      }
    }
  }
}

/// ⋯ beside Open: what there is to do with the selected bar. Read as it is selected, and at each change after.
private struct BarMenu: View {
  let id: Door.AssessmentId
  let title: String
  let model: CalendarModel
  @State private var menu: Rules.CalendarMenu?

  var body: some View {
    HouseMenu {
      BarMenuLines(id: id, menu: menu, model: model)
    } label: {
      Image(systemName: "ellipsis").modifier(CalendarFill())
    }
    .redLines((menu?.groups ?? []).joined().filter { $0.id == "delete" }.map(BarMenuLines.name))
    .menuKind(.bare).menuIndicator(.hidden).fixedSize()
    .accessibilityLabel("More for \(title)")
    .task(id: model.readFor) { menu = await model.menu(id) }
  }
}

/// A bar's menu, under its title and its days.
struct BarMenuLines: View {
  let id: Door.AssessmentId
  let menu: Rules.CalendarMenu?
  let model: CalendarModel

  static func name(_ line: Rules.CalendarMenuLine) -> String {
    line.hint.isEmpty ? line.name : "\(line.name)  (\(line.hint))"
  }

  var body: some View {
    if let menu {
      Section(menu.note) {}
      ForEach(Array(menu.groups.enumerated()), id: \.offset) { at, group in
        if at > 0 { Divider() }
        ForEach(group) { line in
          if line.lines.isEmpty {
            Button(
              Self.name(line),
              role: line.id == "delete" ? .destructive : nil
            ) { model.choose(line.id, on: id) }
          } else {
            Menu(line.hint.isEmpty ? line.name : "\(line.name): \(line.hint)") {
              ForEach(line.lines) { choice in Button(choice.name) { model.choose(choice.id, on: id) } }
            }
          }
        }
      }
    }
  }
}

/// Under the month: a button for each module, No Due Date, what is hidden, and the key.
private struct CalendarFoot: View {
  let shown: Rules.CalendarShown
  let model: CalendarModel

  var body: some View {
    HStack(alignment: .top, spacing: Look.space4) {
      Wrapping(across: Look.space1, down: Look.space1) {
        ForEach(shown.modules) { module in
          toggle(module.name, isHidden: module.isHidden) {
            let (colour, shape) = (BarColour(module.colour).edge, RoundedRectangle(cornerRadius: Look.radiusXs))
            shape.fill(module.isHidden ? .clear : colour).strokeBorder(colour, lineWidth: 2)
          } press: {
            model.hide(module)
          }
          .help("\(module.isHidden ? "Show" : "Hide") \(module.name)")
        }
        if let isHidden = shown.noDueHidden {
          toggle(Labels.noDue, isHidden: isHidden) {
            (isHidden ? Color.clear : Look.dividerHeavy).overlay(alignment: .trailing) {
              Path { $0.addLines([CGPoint(x: 1, y: 0), CGPoint(x: 1, y: 12)]) }
                .stroke(BarColour("").edge, style: StrokeStyle(lineWidth: 2, dash: [3, 3])).frame(width: 2)
            }
          } press: {
            model.toggleNoDue()
          }
        }
        if !shown.hidden.isEmpty { hidden }
      }
      Spacer(minLength: 0)
      HStack(spacing: Look.space4) {
        if shown.hasLoose {
          key(Labels.noModule) { BarColour("").tint.overlay(alignment: .leading) { Look.text3.frame(width: 3) } }
        }
        key(Labels.keyDue) { BarColour("").tint }
        key(Labels.lateWork) { Stripes(colour: BarColour("")) }
      }
      .foregroundStyle(Look.text2)
      .fixedSize()
      .frame(minHeight: 24)
    }
    .font(.system(size: Look.textXs, weight: .semibold))
  }

  private var hidden: some View {
    HouseMenu("\(shown.hidden.count) Hidden") {
      ForEach(shown.hidden) { piece in Button("Show \(piece.title)") { model.show(piece) } }
      Divider()
      Button(Labels.showEvery) { model.show(nil) }
    }
    .fixedSize()
    .accessibilityLabel(Labels.hiddenMenu)
  }

  private func toggle(
    _ name: String, isHidden: Bool, @ViewBuilder _ swatch: () -> some View, press: @escaping () -> Void
  ) -> some View {
    Button(action: press) {
      HStack(spacing: Look.space2) {
        swatch().frame(width: 12, height: 12)
        Text(name).strikethrough(isHidden).foregroundStyle(isHidden ? Look.text2 : Look.text)
      }
      .padding(.horizontal, Look.space2)
      .frame(minHeight: 24)
      .modifier(LitUnder())
    }
    .buttonStyle(.bare)
    .accessibilityAddTraits(isHidden ? [] : .isSelected)
  }

  private func key(_ name: String, @ViewBuilder _ look: () -> some View) -> some View {
    HStack(spacing: Look.space2) {
      look().frame(width: 12, height: 12).clipShape(.rect(cornerRadius: Look.radiusXs))
      Text(name)
    }
  }
}

/// A grey square to press, on the page's own ground (web/calendar/Calendar.module.css, `.arrow` and `.more`).
private struct CalendarFilled<Mark: View>: View {
  let name: String
  let press: () -> Void
  @ViewBuilder let mark: Mark

  var body: some View {
    Button(action: press) { mark.modifier(CalendarFill()) }.buttonStyle(.bare).help(name).accessibilityLabel(name)
  }
}

private struct CalendarFill: ViewModifier {
  @State private var isOver = false

  func body(content: Content) -> some View {
    content
      .frame(width: Look.controlH, height: Look.controlH)
      .background(isOver ? Look.controlFillHover : Look.controlFill, in: .rect(cornerRadius: Look.radiusSm))
      .contentShape(.rect)
      .onHover { isOver = $0 }
  }
}

/// Grey under the pointer.
struct LitUnder: ViewModifier {
  var radius = Look.radiusSm
  @State private var isOver = false

  func body(content: Content) -> some View {
    content.background(isOver ? Look.overlayHover : .clear, in: .rect(cornerRadius: radius)).onHover { isOver = $0 }
  }
}
