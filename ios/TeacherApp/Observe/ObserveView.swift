import FullVisionKit
import SwiftUI

/// The Observe tab (teacher-mobile/tab-observe.ts): the student strip, the feed by day, and the composer at its foot.
struct ObserveView: View {
  /// The sheet on screen: a face's starters.
  enum Sheet: Identifiable {
    case quick(ObsStudent)

    var id: String {
      switch self {
      case .quick(let student): "quick-\(student.id)"
      }
    }
  }

  private struct ReadKey: Equatable {
    let version: Int
    let classID: String?
    let filter: String
    let shown: Int
    let looked: String
  }

  @State private var composing = ObsComposing()
  private static let page = 30
  @Environment(Teacher.self) private var teacher
  @State private var feed = ObsFeed()
  @State private var students: [ObsStudent] = []
  @State private var kinds: [Choice] = []
  @State private var filter = "all"
  @State private var shown = page
  @State private var looked = ""
  @State private var isLooking = false
  @State private var sheet: Sheet?
  @State private var held = HeldDeletes()
  @Environment(\.scenePhase) private var scene
  @State private var notice: UndoNotice?
  @State private var asking: ObsCard?
  /// A student's + Observe on the Students tab, for the composer.
  @AppStorage("td-observe-for") private var observeFor = ""
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ScrollViewReader { scroller in
      list.onChange(of: composing.editing?.id) { _, card in
        if let card { withAnimation { scroller.scrollTo(card, anchor: .bottom) } }
      }
    }
  }

  private var list: some View {
    List {
      if !isLooking { top }
      feedRows
    }
    .listSectionSpacing(.compact)
    .scrollDismissesKeyboard(.interactively)
    // As on Bulletins and in Messages, a tap on the list puts the keyboard away. A face still adds that student.
    .gesture(TapGesture().onEnded { composing.writing = false }, isEnabled: composing.writing)
    .contentMargins(.top, 0, for: .scrollContent)
    .navigationDestination(isPresented: $composing.sweeping) { SweepView() }
    .task(id: ReadKey(version: teacher.version, classID: teacher.classID, filter: filter, shown: shown, looked: looked))
    {
      await load()
    }
    .onChange(of: filter) { shown = Self.page }
    .onChange(of: looked) { shown = Self.page }
    .onChange(of: teacher.classID) {
      filter = "all"
      if composing.editing != nil { composing.stopEditing() }
      composing.draft.students = []
    }
    .onChange(of: observeFor, initial: true) {
      guard !observeFor.isEmpty else { return }
      composing.write(for: observeFor)
      observeFor = ""
    }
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
    .safeAreaInset(edge: .bottom, spacing: 0) {
      VStack(spacing: 0) {
        if !composing.open {
          SearchAndWrite(words: $looked, isOn: $isLooking, name: "Write an Observation") { composing.write() }
        }
        ObsComposer(composing: composing, roster: students, kinds: kinds, delete: delete)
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
              composing.sweeping = true
            } label: {
              Face(name: "Sweep", symbol: "person.3.sequence")
            }
            .accessibilityLabel("Sweep")
            ForEach(students) { student in
              let only = "student:\(student.id)"
              // It shows that student's observations alone, and pressed again, everyone's. Held down, it offers the starters.
              // While writing it adds that student.
              Button {
                if composing.open { composing.write(for: student.id) } else { filter = filter == only ? "all" : only }
              } label: {
                Face(
                  name: student.first, initials: student.initials, color: Self.color(student.color),
                  isChosen: filter == only)
              }
              .accessibilityLabel(student.name)
              .accessibilityAddTraits(filter == only ? .isSelected : [])
              .buttonStyle(FacePress { if !composing.open { sheet = .quick(student) } })
            }
          }
          .buttonStyle(.plain).padding(.horizontal, 16).padding(.top, 14).padding(.bottom, 12)
        }
        // The faces run to the edges of the screen, past the cards' own.
        .scrollClipDisabled()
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
    if cards.isEmpty, !looked.isEmpty {
      ContentUnavailableView.search(text: looked).listRowBackground(Color.clear)
    } else if cards.isEmpty {
      ContentUnavailableView(
        "No Observations", systemImage: "eye", description: Text("Tap the pencil to write one.")
      ).listRowBackground(Color.clear)
    }
    ForEach(Self.days(cards)) { day in
      Section {
        ForEach(day.cards) { card in
          Button {
            if composing.writing { composing.writing = false } else { composing.edit(card) }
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
    case .quick(let student):
      QuickMenu(
        student: student,
        write: {
          self.sheet = nil
          composing.write(for: student.id)
        }, post: { await quickPost(student, $0) })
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
    if let found = await teacher.engine.feed(cid, filter: filter, looked: looked, limit: shown) {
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
