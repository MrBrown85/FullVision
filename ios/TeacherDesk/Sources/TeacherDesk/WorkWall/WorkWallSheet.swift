import SwiftUI
import TeacherKit

private typealias Labels = Rules.WorkWallLabels

/// The Work Wall over Assignments, once there is work to show. It goes when there is none any more.
struct WallOver: ViewModifier {
  let model: AssignmentsModel
  let room: CGSize

  func body(content: Content) -> some View {
    content
      .task(id: model.wall?.readFor) { await model.wall?.read() }
      .sheet(
        isPresented: Binding {
          model.wall?.shown != nil
        } set: { isOpen in
          if !isOpen { model.wall = nil }
        }
      ) {
        if let wall = model.wall { WorkWallSheet(wall: wall, model: model, room: room) }
      }
  }
}

/// The Grader over the page, or over the Work Wall.
struct GraderOver: ViewModifier {
  let model: AssignmentsModel
  let room: CGSize
  let isHere: Bool

  func body(content: Content) -> some View {
    content.sheet(
      item: Binding {
        isHere ? model.grader : nil
      } set: {
        if isHere { model.grader = $0 }
      }
    ) { grader in
      GraderSheet(grader: grader, room: room).onDisappear { model.graded(grader) }
    }
  }
}

/// Every student's work on one assessment, side by side (features/work-wall/web/WorkWall.tsx).
struct WorkWallSheet: View {
  let wall: WorkWall
  let model: AssignmentsModel
  let room: CGSize
  @State private var isScrolling = false

  var body: some View {
    VStack(spacing: 0) {
      if let shown = wall.shown {
        WallHead(shown: shown, wall: wall, grade: { grade($0, shown) }, close: { model.wall = nil })
        Divider()
        filters(shown.wall)
        Divider()
        ScrollView {
          if shown.wall.order.isEmpty {
            Text(Labels.noneMatch).foregroundStyle(Look.text2).padding(.vertical, Look.space6)
          }
          VStack(alignment: .leading, spacing: Look.space5) {
            ForEach(shown.wall.groups, id: \.key) { group($0, shown) }
          }
          .padding(Look.space4)
        }
        .onScrollPhaseChange { isScrolling = $1.isScrolling }
      }
    }
    .frame(width: max(room.width - 48, 704), height: max(room.height - 16, 480))
    .foregroundStyle(Look.text)
    .background(Look.surface)
    .overlay(alignment: .bottom) {
      if let told = model.told {
        UndoMessage(words: told.words, undo: told.change == nil ? nil : { model.takeBack() }).id(told)
      }
    }
    .modifier(GraderOver(model: model, room: room, isHere: true))
  }

  private func grade(_ student: Door.StudentId, _ shown: Rules.WallShown) {
    model.grade(wall.assessmentId, from: student, only: shown.wall.order)
  }

  private func filters(_ shown: Rules.Wall) -> some View {
    HStack(alignment: .top, spacing: Look.space3) {
      ShowChips(
        label: Labels.show,
        chips: shown.chips.map { .init(id: $0.id, name: $0.name, count: $0.count, level: $0.level) },
        chosen: wall.asked.show, choose: wall.show
      )
      .frame(maxWidth: .infinity, alignment: .leading)
      if let by = shown.by {
        Picker(
          by.label,
          selection: Binding {
            wall.asked.by
          } set: {
            wall.look(by: $0)
          }
        ) {
          ForEach(by.choices, id: \.id) { Text($0.name).tag($0.id) }
        }
        .frame(maxWidth: 260, alignment: .trailing)
        .fixedSize(horizontal: false, vertical: true)
      }
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
  }

  private func group(_ group: Rules.WallGroup, _ shown: Rules.WallShown) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if !group.name.isEmpty {
        HStack(spacing: Look.space2) {
          if group.level > 0 { LevelDot(level: group.level).clipShape(.circle) }
          Text(group.name).font(.system(size: Look.textMd, weight: .bold))
          Text(group.count).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
      }
      LazyVGrid(
        columns: [GridItem(.adaptive(minimum: 170), spacing: Look.space4)], alignment: .leading, spacing: Look.space4
      ) {
        ForEach(group.cards, id: \.studentId) { card in
          WallCardPart(card: card, wall: wall, isScrolling: isScrolling) { grade(card.studentId, shown) }
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(group.name.isEmpty ? Labels.all : group.name)
  }
}

/// Its name, what the work is, how the cards are sorted, and the two buttons.
private struct WallHead: View {
  let shown: Rules.WallShown
  let wall: WorkWall
  let grade: (Door.StudentId) -> Void
  let close: () -> Void
  @FocusState private var isOnAdd: Bool

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space3) {
        title
        Spacer(minLength: Look.space3)
        ways
      }
      VStack(alignment: .leading, spacing: Look.space3) {
        title
        ways
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .onAppear { if wall.isAfterAddWork { isOnAdd = true } }
  }

  private var title: some View {
    HStack(spacing: Look.space3) {
      WorkBack(words: Labels.back, press: close).keyboardShortcut(.cancelAction)
      VStack(alignment: .leading, spacing: 2) {
        Text(Labels.workWall).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
        Text(shown.about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).lineLimit(1)
      }
    }
  }

  private var ways: some View {
    HStack(spacing: Look.space3) {
      Picker(
        Labels.sort,
        selection: Binding {
          shown.sort
        } set: {
          wall.sort($0)
        }
      ) {
        ForEach(shown.sorts) { Text($0.name).tag($0.id) }
      }
      .pickerStyle(.segmented)
      .fixedSize()
      Button(Labels.addWork) { wall.addWork() }.focused($isOnAdd)
      Button {
        if let first = shown.wall.order.first { grade(first) }
      } label: {
        Label(Labels.gradeInOrder, systemImage: "play.fill")
      }
      .buttonStyle(.borderedProminent)
      .disabled(shown.wall.order.isEmpty)
    }
    .fixedSize()
  }
}
