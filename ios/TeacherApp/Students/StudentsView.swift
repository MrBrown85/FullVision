import FullVisionKit
import SwiftUI
import TeacherKit

/// The Students tab (teacher-mobile/tab-students.ts): a card for each student, swiped through, with the class list a tap
/// on the name away and Sort on the top bar.
struct StudentsView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.scenePhase) private var scene
  @State private var model = StudentsModel()
  @State private var deck = Deck()
  @State private var pushed: Stop?
  @State private var everyone = false

  var body: some View {
    content
      .background(Color.page)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { sortMenu }
      .task(id: Reading(version: teacher.version, sort: model.sort, class: teacher.classID)) { await read() }
      .task { try? await teacher.door.lookForOldPhotos() }
      // A new order starts at its first card, as the phone page's does.
      .onChange(of: model.sort) {
        Task {
          await read()
          if let first = model.list?.cards.first { deck.deal(first.id) }
        }
      }
      // A delete waiting out its Undo is sent when the app leaves the screen.
      .onChange(of: scene) { if scene == .background { Task { await model.undo.end(teacher) } } }
      .sheet(isPresented: $everyone) {
        if let list = model.list {
          AllStudentsView(students: list.cards) { id in
            everyone = false
            deck.turn(to: id, x: -DeckLook.off(400), seconds: 0.34)
          }
        }
      }
      .navigationDestination(item: $pushed) { stop in
        switch stop {
        case .profile(let sid): ProfileView(student: sid, model: model, open: open)
        case .grade(let work, let sid): GraderView(assessment: work.rawValue, student: sid.rawValue)
        case .everyone: EmptyView()
        }
      }
  }

  @ViewBuilder private var content: some View {
    if let list = model.list {
      if list.cards.isEmpty {
        ContentUnavailableView(
          "No Students", systemImage: "person.2", description: Text("Add students on the desktop app"))
      } else {
        VStack(spacing: 0) {
          PhotoLines(list: list)
          cards(list.cards)
        }
      }
    } else {
      LoadingScreen("Loading Students", lines: .teacher)
    }
  }

  private func cards(_ students: [Rules.PhoneCard]) -> some View {
    let byId = Dictionary(students.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    return DeckView(deck: deck) { id in
      if let student = byId[id] { StudentCardView(student: student, model: model, open: open) }
    }
    .padding(.horizontal, 16)
    .padding(.top, 8)
    // Room for the edges of the cards behind.
    .padding(.bottom, 30)
    .onChange(of: students.map(\.id), initial: true) { _, ids in deck.hold(ids) }
  }

  @ToolbarContentBuilder private var sortMenu: some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      Menu {
        Picker("Sort Students", selection: $model.sort) {
          ForEach(Rules.PhoneOrder.allCases, id: \.self) { Text($0.title).tag($0) }
        }
      } label: {
        Label("Sort Students", systemImage: "arrow.up.arrow.down")
      }
    }
  }

  private func open(_ stop: Stop) {
    if stop == .everyone { everyone = true } else { pushed = stop }
  }

  private func read() async {
    await model.read(teacher)
  }

  private struct Reading: Equatable {
    let version: Int, sort: Rules.PhoneOrder, `class`: String?
  }
}

/// A class about to lose its photos: one quiet line each, at most three.
struct PhotoLines: View {
  @Environment(Teacher.self) private var teacher
  let list: Rules.PhoneCards

  var body: some View {
    if !list.photosGoing.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        ForEach(list.photosGoing, id: \.classId) { line in
          HStack(spacing: 12) {
            Text(line.words).font(.subheadline).foregroundStyle(Color.ink)
            Button("Open Class") { Task { await teacher.switchClass(line.classId.rawValue) } }.buttonStyle(.bordered)
          }
        }
        if !list.moreGoing.isEmpty {
          Text(list.moreGoing).font(.subheadline).foregroundStyle(Color.ink2)
        }
      }
      .padding(16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Color.said)
    }
  }
}
