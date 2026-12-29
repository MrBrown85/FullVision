import SwiftUI
import TeacherKit

/// The Filter button beside the search box, and the panel it opens over the grid.
struct FilterButton: View {
  /// How wide the search box is, with this at its end.
  static let search: CGFloat = 228
  /// The panel hangs from the middle of the box: from the button's, it would run past the edge of a narrow window.
  private static let box = CGRect(
    x: Look.controlH - search, y: 0, width: search, height: Look.controlH)

  let model: GradebookModel
  /// Read as the panel opens, and again at each change while it is open. Nil while it is closed.
  @State private var lists: Rules.FilterLists?
  @State private var isOver = false

  var body: some View {
    Button {
      Task { lists = await model.filterLists() }
    } label: {
      Image(systemName: "line.3.horizontal.decrease")
        .font(.system(size: 13, weight: .medium))
        .foregroundStyle(model.hasFilters ? Look.link : Look.text2)
        .frame(width: Look.controlH, height: Look.controlH)
        .background(
          model.hasFilters ? Look.active.opacity(0.14) : isOver ? Look.controlFillHover : .clear,
          in: .rect(bottomTrailingRadius: Look.radiusSm, topTrailingRadius: Look.radiusSm)
        )
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .onHover { isOver = $0 }
    .help(Rules.GradebookLabels.filter)
    .accessibilityLabel(Rules.GradebookLabels.filter)
    .popover(item: $lists, attachmentAnchor: .rect(.rect(Self.box)), arrowEdge: .bottom) { now in
      FilterPanel(lists: now, model: model).task(id: model.desk.version) {
        if let new = await model.filterLists(), lists != nil { lists = new }
      }
    }
  }
}

/// A list for each thing the class has, one under the other so the panel fits the narrowest window. It stays open while
/// boxes are ticked. The arrow keys move, open and close folders, as in any list on the Mac; Space ticks.
private struct FilterPanel: View {
  /// One line of the panel.
  private enum Choice: Hashable {
    case category(Door.CategoryId)
    case folder(Door.FolderId)
    case competency(Door.CompetencyId)
    case module(Door.ModuleId)
  }

  private static let line: CGFloat = 32
  /// With the button's place and the foot, this keeps it inside a window 600 points high.
  private static let tallest: CGFloat = 340

  let lists: Rules.FilterLists
  let model: GradebookModel
  @State private var chosen: Choice?

  private typealias Labels = Rules.GradebookLabels
  private var folders: [Door.Folder] { lists.competencies.folders }
  private var loose: [Door.Competency] { lists.competencies.loose }

  var body: some View {
    VStack(spacing: 0) {
      if lines > 0 {
        list
        Divider()
      }
      HStack {
        Spacer()
        Button(Labels.clearFilters) { model.clearFilters() }.disabled(!model.hasFilters)
          .buttonStyle(.blueWords).font(.system(size: Look.textXs, weight: .semibold))
      }
      .padding(.vertical, Look.space3).padding(.horizontal, Look.space5)
    }
    .frame(width: 300)
    .deskLook()
    .foregroundStyle(Look.text)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.filter)
  }

  private var list: some View {
    List(selection: $chosen) {
      if !lists.categories.isEmpty {
        Section {
          ForEach(lists.categories) { box(.category($0.id), $0.name, dot: $0.pill.words) }
        } header: {
          heading(Labels.category)
        }
      }
      if !folders.isEmpty || !loose.isEmpty {
        Section {
          ForEach(folders) { folder in
            DisclosureGroup {
              ForEach(folder.competencies) { box(.competency($0.id), $0.name) }
            } label: {
              box(.folder(folder.id), folder.name)
            }
          }
          ForEach(loose) { box(.competency($0.id), $0.name) }
        } header: {
          heading(Labels.competencies)
        }
      }
      if !lists.modules.isEmpty {
        Section {
          ForEach(lists.modules) { box(.module($0.id), $0.name, dot: $0.colour) }
        } header: {
          heading(Labels.modules)
        }
      }
    }
    .listStyle(.sidebar)
    .scrollContentBackground(.hidden)
    .environment(\.defaultMinListRowHeight, Self.line)
    .frame(height: min(Self.tallest, CGFloat(lines) * Self.line + Look.space4))
    .onKeyPress(.space) {
      guard let chosen else { return .ignored }
      let ticks = ticks(chosen)
      let areAll = ticks.allSatisfy(\.wrappedValue)
      for tick in ticks { tick.wrappedValue = !areAll }
      return .handled
    }
  }

  private func heading(_ name: String) -> some View {
    Text(name).font(.system(size: Look.textXs, weight: .bold)).foregroundStyle(Look.text)
  }

  /// How many lines there are with every folder open, the headings among them: the panel stays as tall as one opens.
  private var lines: Int {
    let inFolders = folders.reduce(0) { $0 + 1 + $1.competencies.count }
    return [lists.categories.count, inFolders + loose.count, lists.modules.count].filter { $0 > 0 }
      .reduce(0) { $0 + $1 + 1 }
  }

  /// A checkbox. A folder's stands for every box inside it, and shows a dash when only some are ticked.
  private func box(_ choice: Choice, _ name: String, dot: String = "") -> some View {
    Toggle(sources: ticks(choice), isOn: \.self) {
      HStack(spacing: Look.space2) {
        if let colour = Look.given(dot) { Circle().fill(Color(nsColor: colour)).frame(width: 8, height: 8) }
        Text(name).font(.system(size: Look.textSm)).foregroundStyle(Look.text).lineLimit(1)
      }
    }
    .toggleStyle(.houseTick)
    .tag(choice)
  }

  private func ticks(_ choice: Choice) -> [Binding<Bool>] {
    switch choice {
    case .category(let id): [tick(id, \.categories) { model.filter(categories: $0) }]
    case .module(let id): [tick(id, \.modules) { model.filter(modules: $0) }]
    case .competency(let id): [competency(id)]
    case .folder(let id): folders.first { $0.id == id }?.competencies.map { competency($0.id) } ?? []
    }
  }

  private func competency(_ id: Door.CompetencyId) -> Binding<Bool> {
    tick(id, \.competencies) { model.filter(competencies: $0) }
  }

  private func tick<Id: Equatable>(
    _ id: Id, _ list: KeyPath<Rules.Filters, [Id]>, _ keep: @escaping ([Id]) -> Void
  ) -> Binding<Bool> {
    let ticked = { model.choices?.filters[keyPath: list] ?? [] }
    return Binding {
      ticked().contains(id)
    } set: { isOn in
      keep(ticked().filter { $0 != id } + (isOn ? [id] : []))
    }
  }
}
