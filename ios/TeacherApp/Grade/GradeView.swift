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
    List {
      if list.mode == "toreturn" {
        returns(list)
      } else if !list.any {
        empty("No Assessments", "Make assessments in FullVision on a computer.", all: false)
      } else if list.days.isEmpty {
        if list.mode == "recent" {
          empty("Nothing Recent", "No assessments in the last 30 days.")
        } else {
          empty("No Matches", "No assessments fit the filter.", icon: "line.3.horizontal.decrease", all: false)
        }
      } else {
        ForEach(list.days) { day in
          Section {
            ForEach(day.rows) {
              PieceRow(row: $0, toGrade: list.mode == "tograde", open: { opened = $0 }, show: { sheet = $0 })
            }
          } header: {
            Text(day.title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2).textCase(nil)
          }
        }
      }
    }
    .listSectionSpacing(12)
    .contentMargins(.top, 4, for: .scrollContent)
    .scrollContentBackground(.hidden)
    // The rows scroll behind it, as they do behind the pills above.
    .safeAreaBar(edge: .top) { bar(list) }
  }

  /// The lists that have something in them, and the filter where it works. With one list and no filter, nothing.
  @ViewBuilder private func bar(_ list: GradeList) -> some View {
    let filters = list.any && ["all", "recent"].contains(list.mode)
    if list.segments.count > 1 || filters {
      HStack(spacing: 10) {
        if list.segments.count > 1 {
          Switcher(
            name: "Assessments", chosen: Binding(get: { list.mode }, set: { mode = $0 }),
            choices: list.segments.map { ($0.title, $0.value) }, floats: true)
        } else {
          Spacer()
        }
        if filters { filter(list.filters) }
      }
      .padding(.horizontal, 16).padding(.vertical, 4)
    }
  }

  private func filter(_ on: Int) -> some View {
    Button {
      filtering = true
    } label: {
      Image(systemName: "line.3.horizontal.decrease").font(.body.weight(.semibold))
        .frame(width: 46, height: 46)
        .foregroundStyle(on > 0 ? .white : Color.ink)
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .glassEffect(
      on > 0 ? .regular.tint(Color.action).interactive() : .regular.interactive(), in: .rect(cornerRadius: 10)
    )
    .accessibilityLabel(on > 0 ? "Filter, \(on) On" : "Filter")
  }

  private func returns(_ list: GradeList) -> some View {
    Section {
      ForEach(list.returns) { ReturnRow(row: $0) { opened = $0 } }
    } footer: {
      Text("Graded but not returned. Students see these after you return them.").foregroundStyle(Color.ink2)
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
    // The list on screen emptied and left the slider: stay where that led, even when something waits again.
    if mode != nil { mode = now.mode }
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
