import FullVisionKit
import SwiftUI
import TeacherKit

/// The Work Wall (features/work-wall): everyone's work on one piece, sorted, filtered, and opened in that order.
struct WorkWallView: View {
  private struct Going: Hashable { let student: Door.StudentId, order: [Door.StudentId] }
  private struct ReadKey: Equatable { let version: Int, asked: Rules.WallAsked }

  let assessment: String
  @Environment(Teacher.self) private var teacher
  @Environment(\.dynamicTypeSize) private var size
  @State private var shown: Rules.WallShown?
  @State private var asked = Rules.WallAsked(sort: nil, show: .all, by: "")
  @State private var going: Going?

  private var order: [Door.StudentId] { shown?.wall.order ?? [] }

  var body: some View {
    ScrollView {
      if let shown { content(shown) } else { ProgressView().padding(40) }
    }
    .background(Color.page)
    .navigationTitle("Work Wall")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar { if let shown { sorting(shown) } }
    .safeAreaInset(edge: .bottom, spacing: 0) {
      BigButton("Grade in This Order", systemImage: "play.fill", prominent: true) {
        going = order.first.map { Going(student: $0, order: order) }
      }
      .disabled(order.isEmpty)
      .padding(.horizontal, 16)
      .padding(.vertical, 12)
      .background(.bar)
    }
    .toolbarVisibility(.hidden, for: .tabBar)
    .navigationDestination(item: $going) {
      GraderView(assessment: assessment, student: $0.student.rawValue, order: $0.order.map(\.rawValue))
    }
    .task(id: ReadKey(version: teacher.version, asked: asked)) {
      guard let openClass = teacher.openClass else { return }
      let id = Door.AssessmentId(rawValue: assessment)
      let now = try? await teacher.door.rules.readWorkWall(openClass, id: id, asked: asked)
      guard !Task.isCancelled, let now else { return }
      shown = now
      // It opened on To Grade First or on Level, and stays there as the work is graded.
      if asked.sort == nil { asked.sort = now.sort }
    }
  }

  private func sorting(_ shown: Rules.WallShown) -> some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      Menu("Sort", systemImage: "arrow.up.arrow.down") {
        Picker("Sort", selection: Binding(get: { shown.sort }, set: { asked.sort = $0 })) {
          ForEach(shown.sorts, id: \.id) { Text($0.name).tag($0.id) }
        }
        if let by = shown.wall.by {
          Picker(by.label, selection: $asked.by) { ForEach(by.choices, id: \.id) { Text($0.name).tag($0.id) } }
            .pickerStyle(.menu)
        }
      }
    }
  }

  private func content(_ shown: Rules.WallShown) -> some View {
    VStack(alignment: .leading, spacing: 16) {
      Text(shown.title).font(.title3.bold()).padding(.horizontal, 16)
      ScrollView(.horizontal) {
        HStack(spacing: 8) { ForEach(shown.wall.chips) { pill($0) } }.padding(.horizontal, 16)
      }
      .scrollIndicators(.hidden)
      if shown.wall.groups.isEmpty {
        ContentUnavailableView("No Work Here", systemImage: "square.grid.2x2")
      }
      ForEach(shown.wall.groups, id: \.key) { group in
        VStack(alignment: .leading, spacing: 10) {
          if !group.name.isEmpty {
            Text("\(group.name) \(group.cards.count)").font(.headline).foregroundStyle(LevelLook(group.level).text)
              .accessibilityAddTraits(.isHeader)
          }
          LazyVGrid(
            columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: size.isAccessibilitySize ? 1 : 2),
            spacing: 12
          ) {
            ForEach(group.cards, id: \.studentId) { card in
              Button {
                going = Going(student: card.studentId, order: order)
              } label: {
                WallCardView(assessment: assessment, card: card)
              }
              .buttonStyle(.plain)
            }
          }
        }
        .padding(.horizontal, 16)
      }
    }
    .padding(.vertical, 16)
  }

  private func pill(_ one: Rules.WallChip) -> some View {
    let isOn = one.id == asked.show
    return Button {
      asked.show = one.id
    } label: {
      HStack(spacing: 6) {
        if one.level > 0 { Circle().fill(isOn ? .white : LevelLook(one.level).text).frame(width: 8, height: 8) }
        Text("\(one.name) \(Int(one.count))")
      }
      .font(.subheadline.weight(.semibold))
      .foregroundStyle(isOn ? .white : Color.ink)
      .padding(.horizontal, 12)
      .frame(minHeight: 44)
      .background(isOn ? Color.action : .white, in: .rect(cornerRadius: 10))
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

private struct WallCardView: View {
  let assessment: String
  let card: Rules.WallCard

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      picture.frame(maxWidth: .infinity).frame(height: 170).clipped()
        .overlay(alignment: .bottomTrailing) {
          if !card.pages.isEmpty {
            Text(card.pages).font(.caption.weight(.semibold)).padding(6)
              .background(.white, in: .rect(cornerRadius: 6)).padding(6)
          }
        }
      Text(card.name).font(.subheadline.weight(.semibold)).lineLimit(1)
      if !card.mark.isEmpty {
        Text(card.mark + (card.isDraft ? " · Draft" : "")).font(.footnote.weight(.semibold))
          .foregroundStyle(card.isToGrade ? Color.action : card.level > 0 ? LevelLook(card.level).text : Color.ink2)
      }
    }
    .foregroundStyle(Color.ink)
    .padding(10)
    .frame(maxHeight: .infinity, alignment: .top)
    .background(.white, in: .rect(cornerRadius: 12))
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private var picture: some View {
    if let writing = card.handedIn?.writing, let title = writing.first {
      VStack(alignment: .leading, spacing: 4) {
        Text(title).font(.caption.bold())
        ForEach(writing.dropFirst(), id: \.self) { Text($0).font(.caption) }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .padding(8)
      .background(Color.page, in: .rect(cornerRadius: 8))
      .accessibilityHidden(true)
    } else if let file = card.handedIn?.pages.first {
      WorkPicture(
        page: GradePage(
          assessment: Door.AssessmentId(rawValue: assessment), student: card.studentId, name: card.name),
        id: file.id, size: .thumb)
    } else {
      Text(card.noPage).font(.subheadline).foregroundStyle(Color.ink2)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.page, in: .rect(cornerRadius: 8))
    }
  }
}
