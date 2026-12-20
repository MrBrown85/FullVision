import FullVisionKit
import SwiftUI

/// The Students tab (teacher-mobile/tab-students.ts): a card for each student, swiped through, with the class list a tap
/// on the name away and Sort on the top bar.
struct StudentsView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.scenePhase) private var scene
  @State private var model = StudentsModel()
  @State private var current: String?
  @State private var pushed: Stop?
  @State private var everyone = false

  var body: some View {
    content
      .background(Color.page)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { sortMenu }
      .task(id: Reading(version: teacher.version, sort: model.sort, class: teacher.classID)) { await read() }
      // A new order starts at its first card, as the phone page's does.
      .onChange(of: model.sort) {
        Task {
          await read()
          current = model.list?.students.first?.id
        }
      }
      // A delete waiting out its Undo is sent when the app leaves the screen.
      .onChange(of: scene) { if scene == .background { Task { await model.flush(teacher) } } }
      .sheet(isPresented: $everyone) {
        if let list = model.list {
          AllStudentsView(students: list.students) { id in
            everyone = false
            withAnimation { current = id }
          }
        }
      }
      .navigationDestination(item: $pushed) { stop in
        switch stop {
        case .profile(let sid): ProfileView(student: sid, model: model, open: open)
        case .grade(let aid, let sid): GraderView(assessment: aid, student: sid)
        case .everyone: EmptyView()
        }
      }
  }

  @ViewBuilder private var content: some View {
    if let list = model.list {
      if list.students.isEmpty {
        ContentUnavailableView(
          "No Students", systemImage: "person.2", description: Text("Add students on the desktop app"))
      } else {
        VStack(spacing: 0) {
          PhotoLines(list: list)
          cards(list.students, under: list.photoLines.isEmpty)
        }
      }
    } else {
      ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  /// under: the pages run up under the top bar too, so a card scrolls behind its glass instead of being cut off at
  /// its edge (Colin, Dec 19); not with the photo lines over them.
  private func cards(_ students: [StudentCard], under: Bool) -> some View {
    GeometryReader { box in
      // The pages hand their cards no safe area, so the top bar's height goes in by hand.
      let top = under ? box.safeAreaInsets.top : 0
      TabView(selection: $current) {
        ForEach(students) { student in
          StudentCardView(student: student, model: model, open: open, top: top)
            .tag(Optional(student.id))
        }
      }
      .tabViewStyle(.page(indexDisplayMode: .never))
      // Under the floating tab bar, so a card's rows scroll behind the glass; each card leaves room to scroll clear.
      // Only the container: the keyboard (All Students' search) must not move the pages.
      .ignoresSafeArea(.container, edges: under ? [.top, .bottom] : .bottom)
    }
  }

  @ToolbarContentBuilder private var sortMenu: some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      Menu {
        Picker("Sort Students", selection: $model.sort) {
          ForEach(StudentSort.allCases) { Text($0.title).tag($0) }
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
    let version: Int, sort: StudentSort, `class`: String?
  }
}

/// A class about to lose its photos (shared/photo-expiry.ts): one quiet line each, at most three.
struct PhotoLines: View {
  @Environment(Teacher.self) private var teacher
  let list: StudentsList

  var body: some View {
    if !list.photoLines.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        ForEach(list.photoLines) { line in
          HStack(spacing: 12) {
            Text(line.text).font(.subheadline).foregroundStyle(Color.ink)
            Button("Open Class") { Task { await teacher.switchClass(line.cid) } }.buttonStyle(.bordered)
          }
        }
        if list.photoMore > 0 {
          Text("And \(list.photoMore) more \(list.photoMore == 1 ? "class" : "classes").")
            .font(.subheadline).foregroundStyle(Color.ink2)
        }
      }
      .padding(16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Color.said)
    }
  }
}
