import FullVisionKit
import SwiftUI

/// The Grade tab (teacher-mobile/tab-grade.ts, List): what waits to grade, what waits to return, and every assessment.
struct GradeView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.undoManager) private var undo
  /// The segment on screen; nil until one is chosen, when the list opens where the web page's does.
  @State private var mode: String?
  @State private var list: GradeList?
  @State private var opened: Opened?
  @State private var sheet: PieceSheet?
  @State private var filtering = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Group {
      if let list { content(list) } else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
    }
    .background(Color.page)
    .task(id: [teacher.version, mode?.hashValue ?? 0, opened == nil ? 0 : 1]) { if opened == nil { await read() } }
    .task(id: teacher.classID) {
      let _: Bool? = await teacher.grade("loadQuizzes")
      let _: Bool? = await teacher.grade("refreshAsking")
      await read()
    }
    .onChange(of: teacher.classID) {
      (mode, list) = (nil, nil)
      Task { await teacher.clearUndo(undo) }
    }
    .navigationDestination(item: $opened) { open in
      if open.wall {
        WorkWallView(assessment: open.assessment)
      } else {
        GraderView(assessment: open.assessment, student: open.student, waiting: open.waiting)
      }
    }
    .sheet(item: $sheet) { sheet in
      switch sheet {
      case .addWork(let assessment, let student): AddWorkView(assessment: assessment, student: student)
      case .asking(let row): GroupsAskingView(assessment: row.id, title: row.title)
      }
    }
    .task(id: teacher.toGrade) { await IconCount.show(teacher) }
    .sheet(isPresented: $filtering) { FilterSheet { mode = mode == "recent" && $0 ? "all" : mode } }
  }

  private func content(_ list: GradeList) -> some View {
    VStack(spacing: 0) {
      bar(list).padding(.horizontal, 16).padding(.vertical, 4)
      rows(list)
    }
  }

  private func rows(_ list: GradeList) -> some View {
    List {
      if list.mode == "toreturn" {
        returns(list)
      } else if !list.any {
        empty("No Assessments", "Make assessments in FullVision on a computer.", all: false)
      } else if list.mode == "tograde", list.days.isEmpty {
        empty("All Caught Up", "Nothing is waiting to grade in \(teacher.className).", icon: "checkmark.circle")
      } else {
        ForEach(list.days) { day in
          Section {
            ForEach(day.rows) { PieceRow(row: $0, open: { opened = $0 }, show: { sheet = $0 }) }
          } header: {
            Text(day.title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2).textCase(nil)
          }
        }
      }
    }
    .listSectionSpacing(12)
    .contentMargins(.top, 4, for: .scrollContent)
    .scrollContentBackground(.hidden)
  }

  private func bar(_ list: GradeList) -> some View {
    HStack(spacing: 10) {
      Switcher(
        name: "Assessments", chosen: Binding(get: { list.mode }, set: { mode = $0 }),
        choices: list.segments.map { ($0.count > 0 ? "\($0.title) \($0.count)" : $0.title, $0.value) })
      Button {
        filtering = true
      } label: {
        Image(systemName: "line.3.horizontal.decrease").font(.body.weight(.semibold))
          .frame(width: 46, height: 46)
          .foregroundStyle(list.filters > 0 ? .white : Color.ink)
          .background(list.filters > 0 ? Color.action : .white, in: .rect(cornerRadius: 10))
      }
      .buttonStyle(.plain)
      .accessibilityLabel(list.filters > 0 ? "Filter, \(list.filters) On" : "Filter")
    }
  }

  @ViewBuilder private func returns(_ list: GradeList) -> some View {
    if list.returns.isEmpty {
      empty("Nothing to Return", "Nothing graded is waiting to go back to students in \(teacher.className).")
    } else {
      Section {
        ForEach(list.returns) { ReturnRow(row: $0) { opened = $0 } }
      } footer: {
        Text("Graded but not returned. Students see these after you return them.").foregroundStyle(Color.ink2)
      }
    }
  }

  private func empty(_ title: String, _ text: String, icon: String = "tray", all: Bool = true) -> some View {
    ContentUnavailableView {
      Label(title, systemImage: icon)
    } description: {
      Text(text).foregroundStyle(Color.ink2)
    } actions: {
      if all { Button("See All Assessments") { mode = "all" }.buttonStyle(.bordered) }
    }
    .listRowBackground(Color.clear)
  }

  private func read() async {
    let now: GradeList? = await teacher.grade("list", mode)
    guard !Task.isCancelled, let now, now != list else { return }
    // The rows move rather than jump: a graded piece slides out, counts roll, a switch of segment cross-fades.
    withAnimation(list == nil || still ? nil : .snappy(duration: 0.3)) { list = now }
  }
}

/// What a row of the list opens over it.
enum PieceSheet: Identifiable {
  case addWork(String, String?)
  case asking(GradeList.Row)

  var id: String {
    switch self {
    case .addWork(let assessment, let student): "work \(assessment) \(student ?? "")"
    case .asking(let row): "asking \(row.id)"
    }
  }
}

/// The grader, or the Work Wall, on a piece.
struct Opened: Hashable {
  let assessment: String
  var student: String?
  /// Only the work waiting to be graded.
  var waiting = false
  var wall = false
}
