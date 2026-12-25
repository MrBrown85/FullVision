import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Over the list: which class and view, who and what is shown, and the ways to make work (web/Toolbar.tsx).
struct WorkToolbar: View {
  let model: AssignmentsModel
  /// The view is a menu, not a switch of three.
  let isNarrow: Bool
  @Environment(Desk.self) private var desk
  @State private var search = ""
  @FocusState private var isSearching: Bool
  @FocusState private var isOnFilter: Bool

  private var page: Rules.WorkPage? { model.page }
  private var view: Door.AssignView { page?.view ?? .assess }

  var body: some View {
    Wrapping(across: Look.space2, down: Look.space2, fillsLast: true) {
      Group {
        if desk.isListAway || !desk.isListOpen { ClassMenu(classId: model.classId).fixedSize() }
        if let sections = page?.sections, !sections.isEmpty { SectionSwitch(sections: sections, chosen: model.classId) }
        ViewSwitch(view: view, isNarrow: isNarrow)
        searchBox
        if let page { WorkFilter(page: page, model: model).focused($isOnFilter) }
        if view == .assess, let show = page?.list.show { WorkShowControl(show: show, model: model) }
        HStack(spacing: Look.space2) {
          FilterChips(chips: chips) { isOnFilter = true }
          if view == .assess, model.student != nil {
            Button(Labels.showAllStudents) { model.change { try await $0.pickStudent($1, student: nil) } }.fixedSize()
          }
          more
          MakeWork(model: model)
        }
      }
      .frame(minHeight: 26)
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 0.5) }
    .focusedSceneValue(\.findStudents) { isSearching = true }
  }

  private var searchBox: some View {
    TextField(Labels.search, text: $search)
      .textFieldStyle(.search)
      .frame(width: 220)
      .focused($isSearching)
      .onExitCommand { search = "" }
      .accessibilityLabel(Labels.searchLabel)
      .overlay(alignment: .trailing) {
        if !search.isEmpty {
          Button(Labels.clearSearch, systemImage: "xmark.circle.fill") {
            search = ""
            isSearching = true
          }
          .labelStyle(.iconOnly)
          .buttonStyle(.bare)
          .foregroundStyle(Look.text3)
          .padding(.trailing, 6)
        }
      }
      // It waits for typing to rest, and the box keeps its words.
      .task(id: search) {
        guard search != page?.asked.search ?? "" else { return }
        try? await Task.sleep(for: .milliseconds(search.isEmpty ? 0 : 200))
        if !Task.isCancelled { model.change { [search] in try await $0.searchFor($1, search: search) } }
      }
      .onChange(of: page?.asked.search) { _, now in if !isSearching, let now, now != search { search = now } }
  }

  private var chips: [FilterChips.Chip] {
    (page?.list.filters ?? []).map { filter in
      FilterChips.Chip(
        key: filter.categoryId?.rawValue ?? "ungraded", text: filter.name, tip: Labels.removeFilter,
        spoken: "\(Labels.removeFilter): \(filter.name)"
      ) {
        model.change {
          if let id = filter.categoryId {
            try await $0.pressCategory($1, id: id)
          } else {
            try await $0.pressUngraded($1)
          }
        }
      }
    }
  }

  private var more: some View {
    HouseMenu {
      if view == .assess, page?.list.mayExpand == true {
        Button(Labels.expandAll, systemImage: "rectangle.expand.vertical") { model.expand(true) }
      }
      if view == .assess, page?.list.mayCollapse == true {
        Button(Labels.collapseAll, systemImage: "rectangle.compress.vertical") { model.expand(false) }
      }
      Button(Labels.rubrics, systemImage: "tablecells") { model.over = .rubrics }
      if page?.hasDeleted == true {
        Button(Labels.recentlyDeleted, systemImage: "trash") { model.over = .deleted }
      }
    } label: {
      Text(Image(systemName: "ellipsis"))
    }
    .menuKind(.more)
    .menuIndicator(.hidden)
    .fixedSize()
    .help(Labels.more)
    .accessibilityLabel(Labels.more)
  }
}

/// + New Assessment, and the other ways where there are any.
private struct MakeWork: View {
  let model: AssignmentsModel

  var body: some View {
    let (list, hasOthers) = (model.shown, model.page?.hasOthers == true)
    let make = { model.desk.makeAssessment() }
    if let list, list.mayMake {
      Group {
        if list.mayMakeQuiz || hasOthers {
          HStack(spacing: 0) {
            Button("+ \(Labels.makeAssessment)", action: make)
            Look.onFill.opacity(0.35).frame(width: 1, height: Look.controlH)
            HouseMenu {
              if list.mayMakeQuiz { Button(Labels.quiz) { model.desk.makeQuiz() } }
              if hasOthers { Button(Labels.addFromClass) { model.over = .bringIn } }
            } label: {
              Image(systemName: "chevron.down").font(.system(size: 10, weight: .bold))
            }
            .menuKind(.main).menuIndicator(.hidden).accessibilityLabel(Labels.makeAssessment)
          }
          .background(Look.activeFill, in: .rect(cornerRadius: Look.radiusSm))
        } else {
          Button("+ \(Labels.makeAssessment)", action: make)
        }
      }
      .buttonStyle(.main)
      .fixedSize()
    }
  }
}

/// This class's other sections. A press goes to that one.
private struct SectionSwitch: View {
  let sections: [Rules.Section]
  let chosen: Door.ClassId
  @Environment(Desk.self) private var desk

  var body: some View {
    Segments(
      Labels.sections,
      selection: Binding {
        chosen
      } set: { id in
        Task { await desk.openClass(id) }
      }
    ) {
      ForEach(sections) { Text($0.shortName).tag($0.id).help($0.name) }
    }
    .labelsHidden()
    .fixedSize()
  }
}

/// Assess, Calendar and Bulk Edit: a switch with room, and with less a menu that names the view shown.
private struct ViewSwitch: View {
  let view: Door.AssignView
  let isNarrow: Bool
  @Environment(Desk.self) private var desk

  var body: some View {
    let chosen = Binding {
      view
    } set: { next in
      if next != view { Task { try? await desk.door.setAssignView(next) } }
    }
    let choices = Group {
      Text(Labels.assess).tag(Door.AssignView.assess)
      Text(Labels.calendar).tag(Door.AssignView.calendar)
      Text(Labels.bulkEdit).tag(Door.AssignView.bulk)
    }
    Group {
      if isNarrow {
        HousePicker(Labels.view, selection: chosen) { choices }
      } else {
        Segments(Labels.view, selection: chosen) { choices }
      }
    }
    .labelsHidden()
    .fixedSize()
  }
}

/// All, and each kind of work with something in it. The one that is on, pressed again, goes back to All.
private struct WorkShowControl: View {
  let show: Rules.WorkShowBar
  let model: AssignmentsModel
  @FocusState private var focused: Rules.WorkShow?
  @State private var over: Rules.WorkShow?

  var body: some View {
    HStack(spacing: Look.space1) {
      ForEach(show.choices) { choice in
        Toggle(
          isOn: Binding {
            choice.id == show.chosen
          } set: { _ in
            over = nil
            model.change { try await $0.pressShow($1, show: choice.id) }
          }
        ) {
          HStack(spacing: 6) {
            Text(choice.name)
            if let count = choice.count, count > 0 { badge(Int(count), isAmber: choice.id == .toReturn) }
          }
        }
        .toggleStyle(.housePress)
        .help(choice.tip)
        .focused($focused, equals: choice.id)
        .onHover { over = $0 ? choice.id : over == choice.id ? nil : over }
      }
    }
    .onChange(of: focused) { over = focused }
    .task(id: over) {
      try? await Task.sleep(for: .milliseconds(over == nil ? 0 : 120))
      guard !Task.isCancelled else { return }
      model.preview = over == .all || over == show.chosen ? nil : over
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.show)
  }

  private func badge(_ count: Int, isAmber: Bool) -> some View {
    Text("\(count)")
      .font(.system(size: Look.textXs, weight: .bold))
      .monospacedDigit()
      .foregroundStyle(isAmber ? Look.demoPillText : Look.onFill)
      .padding(.horizontal, 5)
      // Room for two figures, so 9 going to 10 moves nothing.
      .frame(minWidth: 24, minHeight: 18)
      .background(isAmber ? Look.demoPillBg : Look.activeFill, in: .capsule)
  }
}

/// The Filter button, and the panel it opens: the categories, Ungraded Only and Clear Filters.
private struct WorkFilter: View {
  let page: Rules.WorkPage
  let model: AssignmentsModel
  @State private var isOpen = false

  var body: some View {
    Button {
      isOpen.toggle()
    } label: {
      Image(systemName: "line.3.horizontal.decrease.circle" + (page.hasFilters ? ".fill" : ""))
        .foregroundStyle(page.hasFilters ? Look.active : Look.text2)
        .imageScale(.large)
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .help(Labels.filter)
    .accessibilityLabel(Labels.filterLabel)
    .popover(isPresented: $isOpen, arrowEdge: .bottom) { panel }
  }

  private var panel: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if !page.categories.isEmpty { Text(Labels.category).font(.headline) }
      ForEach(page.categories) { category in
        tick(category.isOn) {
          HStack(spacing: Look.space2) {
            if let colour = Look.given(category.colour) {
              Circle().fill(Color(nsColor: colour)).frame(width: 8, height: 8)
            }
            Text(category.name)
          }
        } press: {
          model.change { try await $0.pressCategory($1, id: category.id) }
        }
      }
      Divider()
      tick(page.asked.isUngradedOnly) {
        Text(Labels.ungradedOnly)
      } press: {
        model.change { try await $0.pressUngraded($1) }
      }
      Divider()
      Button(Labels.clearFilters) { model.change { try await $0.clearFilters($1) } }
        .disabled(!page.hasFilters)
        .frame(maxWidth: .infinity, alignment: .trailing)
    }
    .padding(Look.space3)
    .frame(width: 260, alignment: .leading)
  }

  private func tick(_ isOn: Bool, @ViewBuilder _ name: () -> some View, press: @escaping () -> Void) -> some View {
    Toggle(
      isOn: Binding {
        isOn
      } set: { _ in
        press()
      }, label: name
    )
    .toggleStyle(.houseTick)
  }
}
