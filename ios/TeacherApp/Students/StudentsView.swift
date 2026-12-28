import FullVisionKit
import SwiftUI
import TeacherKit

/// The Students tab (teacher-mobile/tab-students.ts): a card for each student, swiped through, with the class list a tap
/// on the name away and Sort on the top bar.
struct StudentsView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.scenePhase) private var scene
  @State private var model = StudentsModel()
  @State private var current: Door.StudentId?
  @State private var pushed: Stop?
  @State private var everyone = false
  /// The top bar's height, measured: the cards run up under the bar, so they start this far down.
  @State private var barTop: CGFloat = 0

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
          current = model.list?.cards.first?.id
        }
      }
      // A delete waiting out its Undo is sent when the app leaves the screen.
      .onChange(of: scene) { if scene == .background { Task { await model.undo.end(teacher) } } }
      .sheet(isPresented: $everyone) {
        if let list = model.list {
          AllStudentsView(students: list.cards) { id in
            everyone = false
            withAnimation { current = id }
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
          cards(list.cards, under: list.photosGoing.isEmpty)
        }
        .onGeometryChange(for: CGFloat.self, of: { $0.safeAreaInsets.top }, action: { if $0 > 0 { barTop = $0 } })
      }
    } else {
      ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  /// The cards side by side, a swipe apart. SwiftUI's own paging scroll, not a page-style TabView: that one is UIKit's
  /// pager, which cut each card off flat at the top bar and handed it no safe area (Colin, Dec 19: names hidden under
  /// the pills). Here each card scrolls behind the bars' glass; neither pager hands a card the bar's height, so it is
  /// measured (barTop) and given to each card. under: not with the photo lines over the cards.
  private func cards(_ students: [Rules.PhoneCard], under: Bool) -> some View {
    ScrollView(.horizontal) {
      LazyHStack(spacing: 0) {
        ForEach(students) { student in
          StudentCardView(student: student, model: model, open: open, top: under ? barTop : 0)
            .containerRelativeFrame(.horizontal)
            .id(Optional(student.id))
        }
      }
      .scrollTargetLayout()
    }
    .scrollTargetBehavior(.paging)
    .scrollPosition(id: $current)
    .scrollIndicators(.hidden)
    .onAppear { if current == nil { current = students.first?.id } }
    // Under the floating tab bar, so a card's rows scroll behind the glass; each card leaves room to scroll clear.
    // Only the container: the keyboard (All Students' search) must not move the pages.
    .ignoresSafeArea(.container, edges: under ? [.top, .bottom] : .bottom)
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
