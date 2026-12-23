import AppIntents
import SwiftUI
import WidgetKit

/// FullVision's widgets (Colin, Dec 19): Right Now, To Do, This Week, the newest bulletin, work that came back, and Reflect, each for
/// every class or one; the Hand In control; and the Live Activities for sending and recording. They read what the app
/// last wrote (Shared/Glance.swift) and ask nothing of the server.
@main
struct FullVisionWidgets: WidgetBundle {
  var body: some Widget {
    RightNowWidget()
    ToDoWidget()
    WeekWidget()
    BulletinWidget()
    BackWidget()
    ReflectWidget()
    HandInControl()
    SendingActivity()
    RecordingActivity()
  }
}

// MARK: Which class

/// Every class, or one: chosen by holding the widget and Edit Widget.
struct ClassChoice: WidgetConfigurationIntent {
  static let title: LocalizedStringResource = "Class"
  static let description = IntentDescription("Show every class, or one.")
  @Parameter(title: "Class") var course: CourseEntity?
}

struct CourseEntity: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Class"
  static let defaultQuery = CourseQuery()
  let id: String
  let name: String
  var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

struct CourseQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [CourseEntity] {
    all().filter { identifiers.contains($0.id) }
  }
  func suggestedEntities() async throws -> [CourseEntity] { all() }
  private func all() -> [CourseEntity] { Glance.all().map { CourseEntity(id: $0.enrollment, name: $0.course) } }
}

// MARK: The timeline

struct Moment: TimelineEntry {
  let date: Date
  /// nil: no one is signed in.
  let glances: [Glance]?
  var relevance: TimelineEntryRelevance?

  var items: [Glance.Item] { Glance.sorted((glances ?? []).flatMap(\.items)) }
  var toDo: [Glance.Item] { Glance.toDo(items, on: date) }
  var signedOut: Bool { glances == nil }
  var many: Bool { (glances ?? []).count > 1 }
  func course(_ enrollment: String) -> String { glances?.first { $0.enrollment == enrollment }?.course ?? "" }
}

/// Now, each of the next seven midnights (so Due Tomorrow becomes Due Today on its own), and 3 PM on each of those days.
/// `ranks`: the afternoon before something is due, and the morning it is due, this widget asks to be on top of a stack.
struct Days: AppIntentTimelineProvider {
  var ranks = true

  func placeholder(in context: Context) -> Moment { Moment(date: Date(), glances: [Self.sample]) }

  func snapshot(for choice: ClassChoice, in context: Context) async -> Moment {
    let kept = Self.kept(choice)
    return Moment(date: Date(), glances: context.isPreview && (kept ?? []).isEmpty ? [Self.sample] : kept)
  }

  func timeline(for choice: ClassChoice, in context: Context) async -> Timeline<Moment> {
    let glances = Self.kept(choice)
    let calendar = Calendar.current
    let today = calendar.startOfDay(for: Date())
    let days = (0...7).compactMap { calendar.date(byAdding: .day, value: $0, to: today) }
    let times = days.dropFirst() + days.compactMap { calendar.date(bySettingHour: 15, minute: 0, second: 0, of: $0) }
    let moments = ([Date()] + times.filter { $0 > Date() }.sorted()).map { at in
      Moment(date: at, glances: glances, relevance: ranks ? Self.rank(at, glances ?? []) : nil)
    }
    return Timeline(entries: moments, policy: .atEnd)
  }

  static func rank(_ at: Date, _ glances: [Glance]) -> TimelineEntryRelevance? {
    Glance.rank(at, glances).map { TimelineEntryRelevance(score: $0.score, duration: $0.hours * 60 * 60) }
  }

  static func kept(_ choice: ClassChoice) -> [Glance]? {
    let all = Glance.all()
    guard !all.isEmpty else { return nil }
    guard let one = choice.course?.id else { return all }
    return all.filter { $0.enrollment == one }
  }

  /// The gallery's example: Demo Mode's science fair proposal.
  static let sample = Glance(
    enrollment: "sample", course: "Science 8",
    items: [
      Glance.Item(
        id: "1", title: "Science Fair Proposal", kind: .due,
        due: Calendar.current.date(byAdding: .day, value: 1, to: Date()), enrollment: "sample")
    ],
    news: Glance.News(id: "n", body: "Bring the question you want to test.", at: Date(), new: true, photo: false),
    back: [Glance.Back(id: "b", title: "Cell Microscope Lab", enrollment: "sample")],
    reflect: Glance.Reflect(open: 1, next: "Goal Check-In", closes: nil))
}

// MARK: The look

/// The app's colours, as the widgets draw them. Ink and the page follow the phone's light or dark, and StandBy.
enum Ink {
  static let red = Color(red: 0.776, green: 0.157, blue: 0.157)
  static let green = Color(red: 0.141, green: 0.541, blue: 0.239)
  static let purple = Color(red: 0.494, green: 0.133, blue: 0.808)
  static let amber = Color(red: 0.72, green: 0.48, blue: 0)
  static let blue = Color(red: 0, green: 0.4, blue: 0.8)

  static func of(_ item: Glance.Item, _ day: Date) -> Color {
    switch item.kind {
    case .missing: red
    case .revise: purple
    case .due: Glance.when(item, on: day) == "Due Today" ? amber : .secondary
    }
  }
}

extension View {
  /// The page behind every widget: the phone's own, so dark mode and StandBy read.
  func page() -> some View { containerBackground(for: .widget) { Color(uiColor: .systemBackground) } }
}

/// A count, with a green check when it is 0 (Colin, Dec 19), so 0 reads as done.
struct Count: View {
  let number: Int
  var alarm = false
  var size: CGFloat = 44

  var body: some View {
    HStack(alignment: .center, spacing: 6) {
      Text("\(number)").font(.system(size: size, weight: .bold, design: .rounded))
        .foregroundStyle(alarm ? Ink.red : .primary)
      if number == 0 {
        Image(systemName: "checkmark.circle.fill").font(size > 30 ? .title2 : .body).foregroundStyle(Ink.green)
          .accessibilityLabel("Done")
      }
    }
  }
}

/// Before anyone has signed in.
struct OpenTheApp: View {
  var body: some View { Text("Open FullVision to see your work.").font(.subheadline).foregroundStyle(.secondary) }
}
