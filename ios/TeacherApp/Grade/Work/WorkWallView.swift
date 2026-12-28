import FullVisionKit
import SwiftUI
import TeacherKit

/// The Work Wall (shared/work-wall.ts): everyone's work on one piece, sorted, filtered, and opened in that order.
struct WorkWallView: View {
  private struct Wall: Decodable, Equatable, Sendable {
    struct Filter: Decodable, Equatable, Sendable { let value: String, title: String, count: Int, level: Int }
    struct Views: Decodable, Equatable, Sendable { let label: String, list: [Row] }
    struct Row: Decodable, Equatable, Sendable { let id: String, name: String }
    struct Section: Decodable, Equatable, Sendable { let title: String, level: Int, rows: [WallCard] }
    let title: String
    let sort: String
    let filters: [Filter]
    let views: Views
    let groups: [Section]
  }
  private struct Going: Hashable { let student: String, order: [String] }

  let assessment: String
  @Environment(Teacher.self) private var teacher
  @Environment(\.dynamicTypeSize) private var size
  @State private var wall: Wall?
  @State private var sort: String?
  @State private var filter = "all"
  @State private var by: String?
  @State private var going: Going?
  private static let sorts = [("name", "Name"), ("tograde", "To Grade First"), ("level", "Level")]

  private var order: [String] { wall?.groups.flatMap { $0.rows.map(\.sid) } ?? [] }

  var body: some View {
    ScrollView {
      if let wall { content(wall) } else { ProgressView().padding(40) }
    }
    .background(Color.page)
    .navigationTitle("Work Wall")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar { if let wall { sorting(wall) } }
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
    .navigationDestination(item: $going) { GraderView(assessment: assessment, student: $0.student, order: $0.order) }
    .task(id: [String(teacher.version), sort ?? "", filter, by ?? ""]) {
      let how = ["sort": sort, "filter": filter, "by": by].compactMapValues { $0 }
      let now: Wall? = await teacher.grade("wall", assessment, how)
      if !Task.isCancelled, let now { (wall, sort) = (now, sort ?? now.sort) }
    }
  }

  private func sorting(_ wall: Wall) -> some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      Menu("Sort", systemImage: "arrow.up.arrow.down") {
        Picker("Sort", selection: Binding(get: { wall.sort }, set: { sort = $0 })) {
          ForEach(Self.sorts, id: \.0) { Text($0.1).tag($0.0) }
        }
        if !wall.views.list.isEmpty {
          Picker(wall.views.label, selection: $by) {
            Text("Whole Piece").tag(String?.none)
            ForEach(wall.views.list, id: \.id) { Text($0.name).tag(String?.some($0.id)) }
          }
          .pickerStyle(.menu)
        }
      }
    }
  }

  private func content(_ wall: Wall) -> some View {
    VStack(alignment: .leading, spacing: 16) {
      Text(wall.title).font(.title3.bold()).padding(.horizontal, 16)
      ScrollView(.horizontal) {
        HStack(spacing: 8) { ForEach(wall.filters, id: \.value) { pill($0) } }.padding(.horizontal, 16)
      }
      .scrollIndicators(.hidden)
      if wall.groups.allSatisfy(\.rows.isEmpty) {
        ContentUnavailableView("No Work Here", systemImage: "square.grid.2x2")
      }
      ForEach(wall.groups, id: \.title) { group in
        VStack(alignment: .leading, spacing: 10) {
          if !group.title.isEmpty {
            Text("\(group.title) \(group.rows.count)").font(.headline).foregroundStyle(LevelLook(group.level).text)
              .accessibilityAddTraits(.isHeader)
          }
          LazyVGrid(
            columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: size.isAccessibilitySize ? 1 : 2),
            spacing: 12
          ) {
            ForEach(group.rows) { row in
              Button {
                going = Going(student: row.sid, order: order)
              } label: {
                WallCardView(assessment: assessment, card: row)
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

  private func pill(_ one: Wall.Filter) -> some View {
    let isOn = one.value == filter
    return Button {
      filter = one.value
    } label: {
      HStack(spacing: 6) {
        if one.level > 0 { Circle().fill(isOn ? .white : LevelLook(one.level).text).frame(width: 8, height: 8) }
        Text("\(one.title) \(one.count)")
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

struct WallCard: Decodable, Equatable, Identifiable, Sendable {
  let sid: String
  let name: String
  /// The first page, when there is one.
  let file: String?
  let pages: Int
  let writing: CardWork.Lines?
  /// Why there is no picture.
  let bare: String
  let text: String
  let level: Int
  let draft: Bool
  let toGrade: Bool
  var id: String { sid }
}

private struct WallCardView: View {
  let assessment: String
  let card: WallCard

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      picture.frame(maxWidth: .infinity).frame(height: 170).clipped()
        .overlay(alignment: .bottomTrailing) {
          if card.pages > 1 {
            Text("\(card.pages) pages").font(.caption.weight(.semibold)).padding(6)
              .background(.white, in: .rect(cornerRadius: 6)).padding(6)
          }
        }
      Text(card.name).font(.subheadline.weight(.semibold)).lineLimit(1)
      if !card.text.isEmpty {
        Text(card.text + (card.draft ? " · Draft" : "")).font(.footnote.weight(.semibold))
          .foregroundStyle(card.toGrade ? Color.action : card.level > 0 ? LevelLook(card.level).text : Color.ink2)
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
    if let writing = card.writing {
      VStack(alignment: .leading, spacing: 4) {
        Text(writing.title).font(.caption.bold())
        ForEach(writing.rest, id: \.self) { Text($0).font(.caption) }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .padding(8)
      .background(Color.page, in: .rect(cornerRadius: 8))
      .accessibilityHidden(true)
    } else if let file = card.file {
      WorkPicture(
        page: GradePage(
          assessment: Door.AssessmentId(rawValue: assessment), student: Door.StudentId(rawValue: card.sid),
          name: card.name), file: file,
        which: "thumb")
    } else {
      Text(card.bare).font(.subheadline).foregroundStyle(Color.ink2)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.page, in: .rect(cornerRadius: 8))
    }
  }
}
