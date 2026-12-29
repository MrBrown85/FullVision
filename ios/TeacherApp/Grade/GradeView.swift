import FullVisionKit
import SwiftUI
import TeacherKit

/// The Grade tab (teacher-mobile/tab-grade.ts, List): what waits to grade, what waits to return, and every assessment.
struct GradeView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.undoManager) private var undo
  /// The segment on screen; nil until one is chosen, when the list opens where the web page's does.
  @State private var mode: Rules.PhoneListAt?
  @State private var list: Rules.PhoneList?
  @State private var opened: Opened?
  @State private var sheet: PieceSheet?
  @State private var filtering = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Group {
      if let list { content(list) } else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
    }
    .background(Color.page)
    .toolbar { filter }
    .safeAreaInset(edge: .bottom, spacing: 0) { new }
    .task(id: [teacher.version, mode?.hashValue ?? 0, opened == nil ? 0 : 1]) { if opened == nil { await read() } }
    .task(id: teacher.classID) {
      guard let openClass = teacher.openClass else { return }
      try? await teacher.door.lookForQuizzes(openClass)
      try? await teacher.door.lookForAsking(openClass)
      await read()
    }
    .onChange(of: teacher.classID) {
      (mode, list) = (nil, nil)
      undo?.removeAllActions()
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
      case .asking(let piece): GroupsAskingView(assessment: piece.id, title: piece.title)
      case .form(let draft): NewFormView(draft: draft) { mode = .all }
      }
    }
    .task(id: teacher.toGrade) { await IconCount.show(teacher) }
    .sheet(isPresented: $filtering) { FilterSheet { filtered($0) } }
  }

  /// The list on screen stays while its filter changes. Recent is a range of its own, so a filter turns it to All.
  private func filtered(_ isOn: Bool) {
    let here = mode ?? list?.at
    mode = here == .recent && isOn ? .all : here
  }

  private func content(_ list: Rules.PhoneList) -> some View {
    List {
      if list.at == .toReturn {
        returns(list)
      } else if list.isEmpty {
        ContentUnavailableView {
          Label("No Assessments", systemImage: "tray")
        } actions: {
          Button("New Assessment") { sheet = .form(draft: "") }.buttonStyle(.borderedProminent)
        }
        .listRowBackground(Color.clear)
      } else if list.days.isEmpty, list.unassigned.isEmpty {
        if list.at == .recent {
          empty("Nothing Recent", "No assessments in the last 30 days.")
        } else {
          empty("No Matches", "No assessments fit the filter.", icon: "line.3.horizontal.decrease", all: false)
        }
      } else {
        if !list.unassigned.isEmpty { drafts(list) }
        ForEach(list.days, id: \.name) { day in
          Section {
            ForEach(day.pieces) {
              PieceRow(piece: $0, toGrade: list.at == .toGrade, open: { opened = $0 }, show: { sheet = $0 })
            }
          } header: {
            Text(day.name).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2).textCase(nil)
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

  /// Saved to finish later. A tap opens it in the form.
  private func drafts(_ list: Rules.PhoneList) -> some View {
    Section {
      ForEach(list.unassigned) { draft in
        Button {
          sheet = .form(draft: draft.id.rawValue)
        } label: {
          VStack(alignment: .leading, spacing: 4) {
            Text(draft.title).font(.headline).foregroundStyle(Color.ink)
            if !draft.due.isEmpty { Text(draft.due).font(.subheadline).foregroundStyle(Color.ink2) }
          }
          .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
        }
        .buttonStyle(RowPress())
      }
    } header: {
      Text("Drafts").font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink2).textCase(nil)
    }
  }

  /// The lists that have something in them. With one list, nothing.
  @ViewBuilder private func bar(_ list: Rules.PhoneList) -> some View {
    if list.segments.count > 1 {
      Switcher(
        name: "Assessments", chosen: Binding(get: { list.at }, set: { mode = $0 }),
        choices: list.segments.map { ($0.name, $0.at) }, floats: true
      )
      .padding(.horizontal, 16).padding(.vertical, 4)
    }
  }

  /// Beside the sync dot, on the lists it works on, so it takes no line of its own (Colin, Dec 25).
  @ToolbarContentBuilder private var filter: some ToolbarContent {
    if let list, !list.isEmpty, [.all, .recent].contains(list.at) {
      ToolbarItem(placement: .topBarTrailing) {
        Button {
          filtering = true
        } label: {
          Label("Filter", systemImage: "line.3.horizontal.decrease" + (list.filters > 0 ? ".circle.fill" : ""))
        }
        .accessibilityLabel(list.filters > 0 ? "Filter, \(Int(list.filters)) On" : "Filter")
      }
    }
  }

  /// Where Observe and Bulletins write theirs: with the filter, the top bar has no room for it.
  private var new: some View {
    Button {
      sheet = .form(draft: "")
    } label: {
      Image(systemName: "plus").font(.title3.weight(.medium)).foregroundStyle(Color.ink)
        .frame(width: 48, height: 48).contentShape(.circle)
    }
    .buttonStyle(.plain)
    .glassEffect(.regular.interactive(), in: .circle)
    .accessibilityLabel("New Assessment")
    .frame(maxWidth: .infinity, alignment: .trailing)
    .padding(.horizontal, 20).padding(.vertical, 8)
  }

  private func returns(_ list: Rules.PhoneList) -> some View {
    Section {
      ForEach(list.returns) { ReturnRow(piece: $0) { opened = $0 } }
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
      if all { Button("See All Assessments") { mode = .all }.buttonStyle(.bordered) }
    }
    .listRowBackground(Color.clear)
  }

  private func read() async {
    guard let openClass = teacher.openClass,
      let now = try? await teacher.door.rules.readPhoneList(openClass, asked: mode),
      !Task.isCancelled, now != list
    else { return }
    // The rows move rather than jump: a graded piece slides out, counts roll, a switch of segment cross-fades.
    withAnimation(list == nil || still ? nil : .snappy(duration: 0.3)) { list = now }
    // The list on screen emptied and left the slider: stay where that led, even when something waits again.
    if mode != nil { mode = now.at }
  }
}

/// What a row of the list opens over it.
enum PieceSheet: Identifiable {
  case addWork(String, String?)
  case asking(Rules.PhonePiece)
  /// New Assessment, or a draft to finish.
  case form(draft: String)

  var id: String {
    switch self {
    case .addWork(let assessment, let student): "work \(assessment) \(student ?? "")"
    case .asking(let piece): "asking \(piece.id.rawValue)"
    case .form(let draft): "form \(draft)"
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
