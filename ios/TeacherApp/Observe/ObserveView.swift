import FullVisionKit
import SwiftUI
import TeacherKit

/// The Observe tab (teacher-mobile/tab-observe.ts): the student strip, the feed by day, and the composer at its foot.
struct ObserveView: View {
  /// The sheet on screen: a face's starters.
  enum Sheet: Identifiable {
    case quick(Door.Student)

    var id: String {
      switch self {
      case .quick(let student): "quick-\(student.id.rawValue)"
      }
    }
  }

  private struct ReadKey: Equatable {
    let version: Int
    let classID: Door.ClassId?
    let asked: Rules.PhoneFeedAsked
  }

  @State private var composing = ObsComposing()
  private static let page = 30
  @Environment(Teacher.self) private var teacher
  @State private var feed: Rules.PhoneFeed?
  @State private var students: [Door.Student] = []
  @State private var box: Rules.PhoneBox?
  /// The feed is one student's, or one type's.
  @State private var student: Door.StudentId?
  @State private var type: Door.ObservationType?
  @State private var shown = page
  @State private var looked = ""
  /// The private notes showing, by key: all hidden again when the tab is left.
  @State private var uncovered: Set<String> = []
  @State private var isLooking = false
  @State private var sheet: Sheet?
  @State private var undo = ObservationUndo()
  @Environment(\.scenePhase) private var scene
  @State private var notice: UndoNotice?
  @State private var asking: Rules.NoteCard?
  /// A student's + Observe on the Students tab, for the composer.
  @AppStorage("td-observe-for") private var observeFor = ""
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ScrollViewReader { scroller in
      list.onChange(of: composing.editing?.card.key) { _, card in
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
    .task(id: ReadKey(version: teacher.version, classID: teacher.openClass, asked: asked)) { await load() }
    .task(id: teacher.classID) {
      if let openClass = teacher.openClass { try? await teacher.door.askForOlder(openClass) }
    }
    .onChange(of: student) { shown = Self.page }
    .onChange(of: type) { shown = Self.page }
    .onChange(of: looked) { shown = Self.page }
    .onChange(of: teacher.classID) {
      show()
      uncovered = []
    }
    .onDisappear { uncovered = [] }
    .onChange(of: observeFor, initial: true) {
      guard !observeFor.isEmpty else { return }
      composing.write(for: Door.StudentId(rawValue: observeFor))
      observeFor = ""
    }
    .onChange(of: scene) { if scene != .active { Task { await undo.end(teacher) } } }
    .sheet(item: $sheet) { sheetContent($0) }
    // Every delete asks first, naming whose it is (Colin, Dec 20 2026); Undo still follows it.
    .alert(
      "Delete \(asking.map { $0.name + "’s" } ?? "This") Observation?", isPresented: .presence($asking),
      presenting: asking
    ) { card in
      Button("Cancel", role: .cancel) {}
      Button("Delete", role: .destructive) { Task { await delete(card) } }
    } message: { card in
      Text(
        "Are you sure you want to delete this observation of \(card.name)?"
          + (!card.followUps.list.isEmpty ? " Its follow-ups are deleted with it." : ""))
    }
    .safeAreaInset(edge: .bottom, spacing: 0) {
      VStack(spacing: 0) {
        if !composing.open {
          SearchAndWrite(words: $looked, isOn: $isLooking, name: "Write an Observation") { composing.write() }
        }
        ObsComposer(composing: composing, roster: students, box: box) { asking = $0 }
      }
    }
    .undoBar($notice)
  }

  /// The four kinds, one track; none lit shows every observation.
  private var filters: [(title: String, value: String)] {
    (box?.types ?? []).map { ($0.name, $0.id.rawValue) }
  }

  private var asked: Rules.PhoneFeedAsked {
    Rules.PhoneFeedAsked(
      studentId: student, type: type, search: looked, uncovered: uncovered.sorted(), limit: Double(shown))
  }

  /// One student's alone, or one type's, or with neither everyone's.
  private func show(_ student: Door.StudentId? = nil, _ type: Door.ObservationType? = nil) {
    (self.student, self.type) = (student, type)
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
            ForEach(students) { each in
              let isOnly = student == each.id
              // It shows that student's observations alone, and pressed again, everyone's. Held down, it offers the starters.
              // While writing it adds that student.
              Button {
                if composing.open { composing.write(for: each.id) } else { show(isOnly ? nil : each.id) }
              } label: {
                Face(
                  name: each.shortName, initials: each.initials, color: Self.color(each.colour), isChosen: isOnly)
              }
              .accessibilityLabel(each.name)
              .accessibilityAddTraits(isOnly ? .isSelected : [])
              .buttonStyle(FacePress { if !composing.open { sheet = .quick(each) } })
            }
          }
          .buttonStyle(.plain).padding(.horizontal, 16).padding(.top, 14).padding(.bottom, 12)
        }
        // The faces run to the edges of the screen, past the cards' own.
        .scrollClipDisabled()
        // As wide as the cards below. No kind lit shows them all; a tap on the lit one turns it off.
        Track(
          name: "Show",
          chosen: Binding(get: { type?.rawValue }, set: { show(nil, $0.flatMap(Door.ObservationType.init)) }),
          choices: filters,
          fill: TypeBlock.fills)
      }
      .textCase(nil).listRowInsets(EdgeInsets())
    }
  }

  private static func color(_ css: String) -> Color {
    Color(hex: UInt32(css.dropFirst(), radix: 16) ?? 0x0066CC)
  }

  @ViewBuilder private var feedRows: some View {
    let days = feed?.days ?? []
    if days.isEmpty, !looked.isEmpty {
      ContentUnavailableView.search(text: looked).listRowBackground(Color.clear)
    } else if feed != nil, days.isEmpty {
      ContentUnavailableView(
        "No Observations", systemImage: "eye", description: Text("Tap the pencil to write one.")
      ).listRowBackground(Color.clear)
    }
    ForEach(days, id: \.day) { day in
      Section {
        ForEach(day.notes, id: \.card.key) { note in
          VStack(alignment: .leading, spacing: 0) {
            Button {
              if composing.writing { composing.writing = false } else { composing.edit(note) }
            } label: {
              ObservationRow(note: note)
            }
            .buttonStyle(.plain)
            ShowWords(card: note.card) { uncovered.formSymmetricDifference([$0]) }
          }
          // Red, as Mail's is: the app's blue tint would otherwise colour it.
          .swipeActions {
            Button("Delete", systemImage: "trash.fill", role: .destructive) { asking = note.card }.tint(.red)
          }
          .contextMenu {
            Button("Show Only \(note.card.name)", systemImage: "person") { show(note.card.studentId) }
          }
        }
      } header: {
        Text(day.name).foregroundStyle(Color.ink2)
      }
    }
    if feed?.hasMore == true {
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

  private func load() async {
    guard let openClass = teacher.openClass else { return }
    if let found = try? await teacher.door.rules.readPhoneFeed(openClass, asked: asked) {
      withAnimation(still ? nil : .snappy) { feed = found }
    }
    students = (try? await teacher.door.readStudents(openClass, order: .lastName)) ?? students
    box = (try? await teacher.door.rules.readPhoneBox(openClass)) ?? box
  }

  private func delete(_ card: Rules.NoteCard) async {
    guard await undo.delete(card, teacher) else { return }
    notice = UndoNotice(text: "Observation Deleted") { await undo.undo(teacher) }
  }

  private func quickPost(_ student: Door.Student, _ starter: Door.Starter) async {
    let posted = await teacher.post(starter.words, for: student.id)
    sheet = nil
    guard let id = posted?.id else {
      notice = posted.map { UndoNotice(text: $0.problem) }
      return
    }
    notice = UndoNotice(text: "Observation Added") { await teacher.takeBack(id, from: student.id) }
  }
}
