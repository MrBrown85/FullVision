import SwiftUI
import TeacherKit

/// Days as the rules keep them: "2026-12-23".
enum Day {
  private static let words: DateFormatter = {
    let days = DateFormatter()
    (days.calendar, days.locale) = (Calendar(identifier: .gregorian), Locale(identifier: "en_US_POSIX"))
    days.dateFormat = "yyyy-MM-dd"
    return days
  }()

  static func date(_ day: String) -> Date? { words.date(from: day) }
  static func of(_ date: Date) -> String { words.string(from: date) }
}

/// A day to type or pick. It saves once it is left, or a moment after the last change, and never halfway through typing
/// one: a year half typed is no day.
struct DayBox: View {
  let name: String
  /// '' for none.
  let day: String
  var first = ""
  /// The day whose month opens when it has none. '' for the earliest it can be, or today.
  var addsOn = ""
  /// It can be taken off, with an × beside it.
  var canClear = false
  /// One of a form's boxes, 40 high with a calendar at its end, as the web's.
  var isField = false
  let leave: (String) -> Void
  @State private var typed = Date.now
  /// The saved day it last showed: while `typed` is still this, nothing has been typed.
  @State private var shown = Date.now
  @State private var isPicking = false
  /// It had no day as its calendar opened, and has none until one is pressed.
  @State private var isEmpty = false
  @State private var isOver = false
  @FocusState private var isIn: Bool

  var body: some View {
    if isField {
      HStack(spacing: Look.space1) {
        entry.frame(maxWidth: .infinity, alignment: .leading)
        Button {
          isEmpty = day.isEmpty
          isPicking = true
        } label: {
          CalendarMark().fill(style: FillStyle(eoFill: true)).frame(width: 13, height: 14)
        }
        .buttonStyle(.quiet)
        .accessibilityLabel("\(Rules.AssignmentsLabels.calendar): \(name)")
        .popover(isPresented: $isPicking, arrowEdge: .bottom) {
          if isEmpty {
            DayCalendar(name: name, first: first, opensOn: addsOn) {
              isPicking = false
              leave($0)
            }
          } else {
            DatePicker(name, selection: $typed, displayedComponents: .date)
              .datePickerStyle(.graphical).labelsHidden().padding(Look.space3)
              .onDisappear(perform: end)
          }
        }
      }
      .modifier(FieldEdge())
      .controlSize(.large)
      .onHover { isOver = $0 }
    } else {
      entry
    }
  }

  /// The day to type in. A form's box has the edge itself.
  @ViewBuilder private var picker: some View {
    let days = DatePicker(name, selection: $typed, displayedComponents: .date).labelsHidden()
    if isField {
      days.datePickerStyle(.field).modifier(Undressed(parts: .date))
    } else {
      days
    }
  }

  @ViewBuilder private var entry: some View {
    if let date = Day.date(day) {
      HStack(spacing: 2) {
        // Not held to `first`: AppKit would make a day before it into that day, and it would be saved.
        picker
          .focused($isIn)
          .modifier(StepsByDay(isIn: isIn, day: $typed))
          .onSubmit(end)
        if canClear, !isField || isOver || isIn {
          Button("\(Shared.remove) \(name)", systemImage: "xmark.circle.fill") {
            typed = shown
            leave("")
          }
          .labelStyle(.iconOnly).buttonStyle(.bare).foregroundStyle(Look.text3)
        }
      }
      .onChange(of: day, initial: true) { (typed, shown) = (date, date) }
      .onChange(of: isIn) { _, now in
        guard !now else { return }
        end()
        // One it can't be puts the old day back.
        if Day.of(typed) < first { typed = date }
      }
      // Gone before the moment was up, as when its row is scrolled away.
      .onDisappear { if typed != shown { end() } }
      .task(id: typed) {
        try? await Task.sleep(for: .milliseconds(1200))
        if !Task.isCancelled { end() }
      }
    } else {
      EmptyDay(name: name, first: first, opensOn: addsOn, give: leave) {
        if isField { Text("yyyy-mm-dd").foregroundStyle(Look.text2) } else { Text(Rules.ObservationsLabels.none) }
      }
    }
  }

  private func end() {
    let now = Day.of(typed)
    // Before 1900 it is a year half typed.
    if now != day, now >= "1900", now >= first { leave(now) }
  }
}

/// ↑ and ↓ in a day go to the day after and the day before. The Mac's own change the part the keyboard is in, and that is
/// the year as the box is come to, so one press moved a piece by a year.
private struct StepsByDay: ViewModifier {
  let isIn: Bool
  @Binding var day: Date
  @State private var watch: Any?

  func body(content: Content) -> some View {
    content
      .onChange(of: isIn, initial: true) {
        end()
        guard isIn else { return }
        watch = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
          guard let step = [126: 1, 125: -1][event.keyCode], event.window?.firstResponder is NSDatePicker,
            event.modifierFlags.isDisjoint(with: [.command, .option, .control]),
            let next = Calendar(identifier: .gregorian).date(byAdding: .day, value: step, to: day)
          else { return event }
          day = next
          return nil
        }
      }
      .onDisappear(perform: end)
  }

  private func end() {
    if let watch { NSEvent.removeMonitor(watch) }
    watch = nil
  }
}

/// The calendar at the end of a form's day, as the web's browser draws it: an empty page under a solid band.
private struct CalendarMark: Shape {
  func path(in box: CGRect) -> Path {
    var mark = Path()
    let (edge, band) = (box.width / 10, box.height * 0.32)
    let page = CGRect(x: box.minX, y: box.minY + edge, width: box.width, height: box.height - edge)
    mark.addRoundedRect(in: page, cornerSize: CGSize(width: edge, height: edge))
    mark.addRect(
      CGRect(x: page.minX + edge, y: box.minY + band, width: page.width - edge * 2, height: box.height - band - edge))
    for x in [0.15, 0.75] {
      mark.addRect(CGRect(x: box.minX + box.width * x, y: box.minY, width: edge, height: edge))
    }
    return mark
  }
}

/// A day still to be given. ✓, Return, or leaving the box once a day is chosen gives it. Escape and × give none, and so
/// does leaving it as it opened.
struct GiveDay: View {
  let name: String
  /// The earliest it can be. '' for any.
  let first: String
  let give: (String?) -> Void
  @State private var date: Date
  @State private var isChosen = false
  @State private var isOver = false
  private enum Part { case day, yes, no }
  @FocusState private var at: Part?

  init(name: String, first: String, give: @escaping (String?) -> Void) {
    (self.name, self.first, self.give) = (name, first, give)
    _date = State(initialValue: max(.now, Day.date(first) ?? .distantPast))
  }

  var body: some View {
    HStack(spacing: Look.space1) {
      DatePicker(name, selection: $date, in: (Day.date(first) ?? .distantPast)..., displayedComponents: .date)
        .labelsHidden()
        .focused($at, equals: .day)
        .modifier(StepsByDay(isIn: at == .day, day: $date))
        .onSubmit { end(true) }
      Button(name, systemImage: "checkmark") { end(true) }.labelStyle(.iconOnly).focused($at, equals: .yes)
      Button(Shared.cancel, systemImage: "xmark") { end(false) }.labelStyle(.iconOnly).focused($at, equals: .no)
    }
    .onAppear { at = .day }
    .onChange(of: date) { isChosen = true }
    .onChange(of: at) { was, now in if was != nil, now == nil { end(isChosen) } }
    .onDisappear { end(isChosen) }
    .onExitCommand { end(false) }
  }

  private func end(_ isGiven: Bool) {
    guard !isOver else { return }
    isOver = true
    let day = Day.of(date)
    // Before 1900 it is a year half typed.
    give(isGiven && day >= "1900" && day >= first ? day : nil)
  }
}
