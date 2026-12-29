import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels
private typealias Act = CompetenciesModel

/// A competency in the list: its colour, code, name and the first line of its wording. A press opens its card
/// (features/class-settings/web/CompetencyRow.tsx).
struct MapRowPart: View {
  let model: CompetenciesModel
  let now: Rules.MapNow
  let row: Rules.MapRow
  let folder: Door.FolderId?
  let focus: FocusState<CompetenciesModel.Box?>.Binding
  @State private var isOver = false
  /// Held over another in no folder for a moment: letting go puts both in a new folder.
  @State private var joins = false

  var body: some View {
    let competency = row.competency
    let isOpen = model.opened.contains(competency.id)
    VStack(alignment: .leading, spacing: 0) {
      head(competency, isOpen)
      if isOpen {
        Divider()
        CompetencyCard(model: model, now: now, row: row, focus: focus)
      }
    }
    .background(joins ? Look.activeLight : .clear)
    .background(Look.surface)
    .overlay(alignment: .leading) { Rectangle().fill(Look.colour(competency.colour)).frame(width: 4) }
    .overlay(alignment: .top) { if isOver, !joins { Rectangle().fill(Look.active).frame(height: 2) } }
    .clipShape(.rect(cornerRadius: Look.radiusSm))
    .overlay {
      RoundedRectangle(cornerRadius: Look.radiusSm)
        .strokeBorder(joins ? Look.active : Look.dividerSubtle, lineWidth: joins ? 2 : 1)
    }
    .dropDestination(for: String.self) { ids, _ in
      guard let id = ids.first.map(Door.CompetencyId.init(rawValue:)), id != competency.id else { return false }
      if joins {
        model.addFolder([id, competency.id])
      } else {
        model.press(Act.act(.place, [id], folder: folder, before: competency.id))
      }
      return true
    } isTargeted: {
      (isOver, joins) = ($0, false)
    }
    .task(id: isOver) {
      guard isOver, folder == nil else { return }
      try? await Task.sleep(for: .milliseconds(300))
      if !Task.isCancelled, isOver { joins = true }
    }
  }

  private func head(_ competency: Door.ClassCompetency, _ isOpen: Bool) -> some View {
    HStack(spacing: Look.space2) {
      MoveGrip(name: "\(Labels.moveCompetency): \(competency.name)", carries: competency.id.rawValue) {
        model.press(Act.act($0 < 0 ? .up : .down, [competency.id]))
      }
      HStack(spacing: Look.space2) {
        // Both follow each letter typed in the card.
        Text(model.boxes.text(in: .code(competency.id), saved: competency.code))
          .font(.system(size: Look.textXs, weight: .bold)).lineLimit(1)
          .frame(width: 60, alignment: .leading)
        VStack(alignment: .leading, spacing: 1) {
          Text(model.boxes.text(in: .name(competency.id), saved: competency.name)).fontWeight(.semibold)
          Text(competency.words).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        }
        .lineLimit(1)
        Spacer(minLength: 0)
        Text(row.about).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
      }
      .contentShape(.rect)
      .overlay {
        FoldButton(name: "\(competency.code) \(competency.name)", isOpen: isOpen) { model.open(competency.id) }
      }
      HouseMenu("\(Labels.moreActions) \(competency.name)", systemImage: "ellipsis") {
        if competency.isEdited {
          Button(Labels.restoreWording) { model.press(Act.act(.restore, [competency.id])) }
        }
        Button(Labels.removeFromClass, role: .destructive) { model.press(Act.act(.remove, [competency.id])) }
      }
      .redLines(Labels.removeFromClass)
      .menuKind(.quiet)
      .labelStyle(.iconOnly)
      .menuIndicator(.hidden)
      .fixedSize()
    }
    .padding(.leading, Look.space2)
    .padding([.trailing, .vertical], Look.space2)
  }
}

/// Dragged, or moved with ↑ and ↓.
struct MoveGrip: View {
  let name: String
  let carries: String
  let step: (Int) -> Void

  var body: some View {
    Image(systemName: "line.3.horizontal")
      .foregroundStyle(Look.text3)
      .frame(width: 24, height: 28)
      .contentShape(.rect)
      .draggable(carries)
      .focusable()
      .onKeyPress(.upArrow) { by(-1) }
      .onKeyPress(.downArrow) { by(1) }
      .accessibilityElement()
      .accessibilityLabel(name)
      .accessibilityAdjustableAction { step($0 == .increment ? 1 : -1) }
  }

  private func by(_ by: Int) -> KeyPress.Result {
    step(by)
    return .handled
  }
}

/// One competency open: its name, wording, I Can statements and levels, and where it belongs
/// (features/class-settings/web/CompetencyCard.tsx).
private struct CompetencyCard: View {
  let model: CompetenciesModel
  let now: Rules.MapNow
  let row: Rules.MapRow
  let focus: FocusState<CompetenciesModel.Box?>.Binding
  @State private var isWording = false

  private var competency: Door.ClassCompetency { row.competency }
  private var id: Door.CompetencyId { competency.id }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      HStack(spacing: Look.space3) {
        field(.name(id), Labels.title, competency.name)
        field(.code(id), Labels.code, competency.code).frame(width: 110)
      }
      wording
      statements
      LevelsPart(model: model, id: id, levels: model.levels[id] ?? [])
      HStack {
        Hint(competency.iCan.isEmpty ? Labels.noICan : Labels.shownIn)
        Spacer(minLength: 0)
        Button(Labels.whereAppear) { model.showing = competency }.buttonStyle(.blueWords)
      }
      belongs
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space4)
  }

  private func field(_ box: CompetenciesModel.Box, _ name: String, _ saved: String) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(name).fontWeight(.semibold)
      SavedField(model: model, box: box, name: name, saved: saved, focus: focus)
    }
  }

  private var wording: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack {
        Text(Labels.curricularCompetency).fontWeight(.semibold)
        Spacer(minLength: 0)
        if !isWording {
          Button(Labels.editWording) {
            isWording = true
            model.fresh = .words(id)
          }
          .buttonStyle(.blueWords)
        }
      }
      if isWording {
        TextField(
          Labels.curricularCompetency, text: model.boxes.binding(to: .words(id), saved: competency.words),
          axis: .vertical
        )
        .labelsHidden()
        .textFieldStyle(.house)
        .lineLimit(3...8)
        .focused(focus, equals: .words(id))
        .modifier(TakesNewBoxKeyboard(model: model, box: .words(id), focus: focus))
        .onExitCommand {
          model.boxes.putBack(.words(id))
          isWording = false
        }
        .onChange(of: focus.wrappedValue) { was, _ in if was == .words(id) { isWording = false } }
      } else {
        Text(competency.words.isEmpty ? Labels.noWording : competency.words)
          .fixedSize(horizontal: false, vertical: true)
        Hint(row.source)
      }
    }
  }

  /// Reports print the first, so they can be put in order.
  private var statements: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(Labels.iCanStatements).fontWeight(.semibold)
      ForEach(Array(competency.iCan.enumerated()), id: \.offset) { at, statement in
        HStack(spacing: Look.space2) {
          MoveGrip(name: "\(Labels.moveICan) \(at + 1)", carries: "ican \(at)") {
            model.place(iCan: at, of: id, to: at + $0)
          }
          SavedField(
            model: model, box: .iCan(id, at), name: "\(Labels.iCanStatements) \(at + 1)", saved: statement, focus: focus
          )
          Button(Labels.deleteICan, systemImage: "xmark") { model.place(iCan: at, of: id, to: nil) }
            .labelStyle(.iconOnly).buttonStyle(.quiet).help(Labels.deleteICan)
        }
        .dropDestination(for: String.self) { carried, _ in
          guard let from = carried.first.flatMap({ $0.hasPrefix("ican ") ? Int($0.dropFirst(5)) : nil }) else {
            return false
          }
          model.place(iCan: from, of: id, to: at)
          return true
        }
      }
      SavedField(
        model: model, box: .newICan(id), name: Labels.addICan, saved: "", prompt: Labels.addICanHint, focus: focus
      )
      .padding(.leading, 32)
    }
  }

  /// Its folder, its course in a combined class, and its colour.
  @ViewBuilder private var belongs: some View {
    HStack(spacing: Look.space3) {
      if !now.map.folders.isEmpty {
        HousePicker(
          Labels.folder,
          selection: Binding {
            competency.folder
          } set: {
            model.press(Act.act(.place, [id], folder: $0))
          }
        ) {
          Text(Labels.none).tag(Door.FolderId?.none)
          ForEach(now.map.folders) { Text($0.name).tag(Door.FolderId?.some($0.id)) }
        }
        .fixedSize()
      }
      let courses = now.map.subjects.filter { !$0.isGone }
      if courses.count > 1 {
        HousePicker(
          Labels.course,
          selection: Binding {
            competency.subject
          } set: {
            model.press(Act.act(.course, [id], subject: $0))
          }
        ) { ForEach(courses) { Text($0.name).tag(Door.SubjectId?.some($0.id)) } }
        .fixedSize()
      }
      Spacer(minLength: 0)
      Swatches(colours: now.colours, chosen: competency.colour) {
        model.press(Act.act(.colour, [id], text: $0))
      }
    }
  }
}

/// What each level means for this competency. Write Your Own opens the four to type
/// (features/class-settings/web/Levels.tsx).
private struct LevelsPart: View {
  let model: CompetenciesModel
  let id: Door.CompetencyId
  let levels: [Door.LevelMeaning]
  @State private var typed: [Double: String]?

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack {
        Text(Labels.levels).fontWeight(.semibold)
        Spacer(minLength: 0)
        if typed == nil { Button(Labels.writeOwn) { typed = [:] }.buttonStyle(.blueWords) }
      }
      Grid(alignment: .topLeading, horizontalSpacing: Look.space3, verticalSpacing: 6) {
        ForEach(levels, id: \.level) { level in
          GridRow {
            Text(level.name).bold()
            if typed == nil {
              VStack(alignment: .leading, spacing: 1) {
                Text(level.words)
                if !level.next.isEmpty { Hint("\(Labels.nextStep) \(level.next)") }
              }
              .fixedSize(horizontal: false, vertical: true)
              .frame(maxWidth: .infinity, alignment: .leading)
            } else {
              box(level)
            }
          }
        }
      }
      if typed != nil {
        HStack {
          Hint(Labels.leaveLevelEmpty)
          Spacer(minLength: 0)
          Button(Labels.cancel) { typed = nil }
          Button(Labels.save) {
            model.save(levels: typed ?? [:], of: id)
            typed = nil
          }
          .buttonStyle(.main)
        }
      }
    }
  }

  private func box(_ level: Door.LevelMeaning) -> some View {
    TextField(
      level.name,
      text: Binding {
        typed?[level.level] ?? level.words
      } set: {
        if $0 != level.words || typed?[level.level] != nil { typed?[level.level] = $0 }
      }, axis: .vertical
    )
    .labelsHidden()
    .textFieldStyle(.house)
    .lineLimit(2...6)
  }
}
