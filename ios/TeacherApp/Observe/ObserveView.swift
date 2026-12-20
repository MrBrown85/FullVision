import FullVisionKit
import SwiftUI

/// The Observe tab (teacher-mobile/tab-observe.ts): the student strip, the feed by day, and New Observation.
struct ObserveView: View {
  /// The sheet on screen: switching from one to another swaps it in place.
  enum Sheet: Identifiable {
    case new(String?)
    case edit(ObsCard)
    case quick(ObsStudent)

    var id: String {
      switch self {
      case .new(let sid): "new-\(sid ?? "")"
      case .edit(let card): "edit-\(card.id)"
      case .quick(let student): "quick-\(student.id)"
      }
    }
  }

  private struct ReadKey: Equatable {
    let version: Int
    let classID: String?
    let filter: String
    let shown: Int
  }

  private static let page = 30
  @Environment(Teacher.self) private var teacher
  @State private var feed = ObsFeed()
  @State private var students: [ObsStudent] = []
  @State private var kinds: [Choice] = []
  @State private var filter = "all"
  @State private var shown = page
  @State private var sheet: Sheet?
  @State private var held = HeldDeletes()
  @Environment(\.scenePhase) private var scene
  @State private var notice: UndoNotice?
  @State private var asking: ObsCard?
  @State private var sweeping = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    List {
      top
      feedRows
    }
    .listSectionSpacing(.compact)
    .contentMargins(.top, 0, for: .scrollContent)
    .navigationDestination(isPresented: $sweeping) { SweepView() }
    .task(id: ReadKey(version: teacher.version, classID: teacher.classID, filter: filter, shown: shown)) {
      await load()
    }
    .onChange(of: filter) { shown = Self.page }
    .onChange(of: teacher.classID) { filter = "all" }
    .onChange(of: scene) { if scene != .active { Task { await held.flush() } } }
    .sheet(item: $sheet) { sheetContent($0) }
    // Every delete asks first, naming whose it is (Colin, Dec 20 2026); Undo still follows it.
    .alert(
      "Delete \(asking.map { $0.name + "’s" } ?? "This") Observation?", isPresented: asked, presenting: asking
    ) { card in
      Button("Cancel", role: .cancel) {}
      Button("Delete", role: .destructive) { hold(card) }
    } message: { card in
      Text(
        "Are you sure you want to delete this observation of \(card.name)?"
          + (card.followUps > 0 ? " Its follow-ups are deleted with it." : ""))
    }
    // From iOS 26.1 New Observation is the tab bar's accessory (FrameView, ScreenAccessory); before it, a glass
    // circle by the bar's right end.
    .safeAreaInset(edge: .bottom, alignment: .trailing) {
      if #unavailable(iOS 26.1) {
        Button("New Observation", systemImage: "square.and.pencil") { sheet = .new(nil) }
          .labelStyle(.iconOnly).font(.title2.weight(.medium)).foregroundStyle(Color.action)
          .frame(width: 56, height: 56)
          .glassEffect(.regular.interactive(), in: .circle)
          .padding(.trailing, 16).padding(.bottom, 4)
      }
    }
    .undoBar($notice)
  }

  /// The four kinds, one track; none lit shows every observation.
  private var filters: [(title: String, value: String)] {
    kinds.map { ($0.title, "sentiment:\($0.id)") }
  }

  private var asked: Binding<Bool> {
    Binding(get: { asking != nil }, set: { if !$0 { asking = nil } })
  }

  /// The faces and the filter track, spaced as the phone page's (.m-obs-faces, .m-obs-track).
  /// A header, not a row, so the list does not trim the track's corners.
  private var top: some View {
    Section {
    } header: {
      VStack(spacing: 0) {
        ScrollView(.horizontal, showsIndicators: false) {
          HStack(alignment: .top, spacing: 12) {
            Button {
              sweeping = true
            } label: {
              Face(name: "Sweep", symbol: "person.3.sequence")
            }
            .accessibilityLabel("Sweep")
            ForEach(students) { student in
              Button {
                sheet = .quick(student)
              } label: {
                Face(name: student.first, initials: student.initials, color: Self.color(student.color))
              }
              .accessibilityLabel(student.name)
            }
          }
          .buttonStyle(.plain).padding(.horizontal, 16).padding(.top, 14).padding(.bottom, 12)
        }
        // As wide as the cards below. No kind lit shows them all; a tap on the lit one turns it off.
        Track(
          name: "Show",
          chosen: Binding(get: { filter.hasPrefix("sentiment:") ? filter : nil }, set: { filter = $0 ?? "all" }),
          choices: filters,
          fill: Dictionary(uniqueKeysWithValues: TypeBlock.fills.map { ("sentiment:\($0.key)", $0.value) }))
      }
      .textCase(nil).listRowInsets(EdgeInsets())
    }
  }

  private static func color(_ css: String) -> Color {
    Color(hex: UInt32(css.dropFirst(), radix: 16) ?? 0x0066CC)
  }

  @ViewBuilder private var feedRows: some View {
    let cards = feed.cards.filter { !held.ids.contains($0.id) }
    if cards.isEmpty {
      ContentUnavailableView(
        "No Observations", systemImage: "eye", description: Text("Tap New Observation to record one")
      ).listRowBackground(Color.clear)
    }
    ForEach(Self.days(cards)) { day in
      Section {
        ForEach(day.cards) { card in
          Button {
            sheet = .edit(card)
          } label: {
            ObservationRow(card: card)
          }
          .buttonStyle(.plain)
          // Red, as Mail's is: the app's blue tint would otherwise colour it.
          .swipeActions { Button("Delete", systemImage: "trash.fill", role: .destructive) { delete(card) }.tint(.red) }
          .contextMenu {
            Button("Show Only \(card.name)", systemImage: "person") { filter = "student:\(card.sid)" }
          }
        }
      } header: {
        Text(ObsWhen.dayLabel(day.id)).foregroundStyle(Color.ink2)
      }
    }
    if feed.total > feed.cards.count {
      Button("Show More") { shown += Self.page }.frame(maxWidth: .infinity).listRowBackground(Color.clear)
    }
  }

  @ViewBuilder private func sheetContent(_ sheet: Sheet) -> some View {
    switch sheet {
    case .new(let sid): NewObservationView(student: sid)
    case .edit(let card): EditObservationView(card: card) { hold($0) }
    case .quick(let student):
      QuickMenu(student: student, write: { self.sheet = .new(student.id) }, post: { await quickPost(student, $0) })
    }
  }

  struct Day: Identifiable {
    let id: String
    var cards: [ObsCard]
  }

  /// The cards under their day's heading, the newest first.
  static func days(_ cards: [ObsCard]) -> [Day] {
    cards.reduce(into: []) { out, card in
      if out.last?.id == card.day {
        out[out.count - 1].cards.append(card)
      } else {
        out.append(Day(id: card.day, cards: [card]))
      }
    }
  }

  private func load() async {
    guard let cid = teacher.classID else { return }
    if let found = await teacher.engine.feed(cid, filter: filter, limit: shown) {
      withAnimation(still ? nil : .snappy) { feed = found }
    }
    if let found = await teacher.engine.students(cid) { students = found }
    if let found = await teacher.engine.kinds() { kinds = found }
  }

  private func delete(_ card: ObsCard) {
    asking = card
  }

  /// A delete hides the card and offers Undo before it reaches the data layer, in the class it was made in.
  private func hold(_ card: ObsCard) {
    guard let cid = teacher.classID else { return }
    let teacher = teacher
    held.hold(card.id) {
      await teacher.engine.delete(card.id, of: card.sid, in: cid)
      teacher.changed()
    }
    notice = UndoNotice(text: "Observation Deleted") { held.undo(card.id) }
  }

  private func quickPost(_ student: ObsStudent, _ starter: Starter) async {
    let draft = ObsDraft(
      students: [student.id], text: starter.text, sentiment: starter.sentiment, context: starter.context,
      tags: starter.dims, starter: starter.key.hasPrefix("suggested-") ? nil : starter.key)
    let saved = await teacher.saveObservation(draft)
    guard saved.complete else {
      // As the phone page does: an error closes the menu, and a full phone leaves it open, to try again.
      if saved.thrown { sheet = nil }
      notice = saved.problem.map { UndoNotice(text: $0) }
      return
    }
    sheet = nil
    notice = UndoNotice(text: "Observation Added") {
      for id in saved.ids { await teacher.deleteObservation(id, of: student.id) }
    }
  }
}
