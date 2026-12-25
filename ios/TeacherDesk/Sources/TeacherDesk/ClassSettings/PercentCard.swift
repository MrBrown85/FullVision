import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// How the letter grade and % come from points and proficiency. Locked until Edit
/// (features/class-settings/web/PercentCard.tsx).
struct PercentCard: View {
  let model: GradingModel
  let now: Rules.GradingNow
  let onCopy: () -> Void
  @State private var loose: Door.CategoryId?

  var body: some View {
    let isEditing = model.draft != nil
    SettingsCard(title: Labels.coursePercent) {
      EditButtons(model: model, now: now)
    } inside: {
      Hint(Labels.aboutCoursePercent)
      if now.tab.style == .proficiency { Notice { Text(Labels.percentNotUsed) } }
      if let notice = now.notice {
        TypedOverNotice(
          says: notice.says, lines: notice.lines, done: notice.isKept ? Labels.discardMine : Labels.dismiss
        ) { model.dismiss() }
      }
      WeightBar(model: model, categories: now.categories.map(\.category), isEditing: isEditing)
      Text(Labels.categories).fontWeight(.semibold)
      if now.categories.isEmpty { Hint(Labels.noCategories) }
      if isEditing { CategoryRows(model: model, now: now) } else { lines }
      if !now.categories.isEmpty { Hint(Labels.aboutModes) }
      if !now.uncategorized.isEmpty { uncategorized(isEditing) }
      if isEditing { foot }
      shownAs(isEditing)
      VStack(alignment: .leading, spacing: 5) {
        Text(Labels.howPercentWorks).font(.system(size: Look.textSm, weight: .semibold))
        ForEach(now.rules, id: \.self) { Text($0) }
      }
      .fixedSize(horizontal: false, vertical: true)
      .padding(Look.space3)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
    }
  }

  /// The saved categories, a line of text each.
  private var lines: some View {
    Grid(alignment: .leading, horizontalSpacing: Look.space3, verticalSpacing: Look.space2) {
      ForEach(now.categories, id: \.category.id) { row in
        GridRow {
          Text(row.category.name.isEmpty ? Labels.unnamed : row.category.name)
            .frame(maxWidth: .infinity, alignment: .leading)
          Text("\(row.category.weight.formatted())%").monospacedDigit()
          Text(row.mode).foregroundStyle(Look.text2)
        }
        Divider()
      }
    }
  }

  private func uncategorized(_ isEditing: Bool) -> some View {
    Notice {
      HStack(spacing: Look.space2) {
        Text(now.uncategorized)
        Spacer(minLength: 0)
        if isEditing {
          HousePicker(Labels.moveTo, selection: $loose) {
            Text(Labels.chooseCategory).tag(Door.CategoryId?.none)
            ForEach(now.toChoose) { Text($0.name).tag(Door.CategoryId?.some($0.id)) }
          }
          .labelsHidden()
          .fixedSize()
          Button(Labels.move) {
            guard let to = loose else { return }
            let classId = model.classId
            loose = nil
            model.change { try await $0.moveLoose(classId, draft: $1, to: to) }
          }
          .disabled(loose == nil)
        }
      }
    }
  }

  private var foot: some View {
    HStack(spacing: Look.space4) {
      Button(Labels.addCategory) { model.change { try await $0.addCategory($1) } }.buttonStyle(.blueWords)
      Button(Labels.copyFrom, action: onCopy).buttonStyle(.blueWords)
      Spacer(minLength: 0)
      Text(now.total).monospacedDigit().spoken(now.total)
    }
  }

  private func shownAs(_ isEditing: Bool) -> some View {
    SettingsChoice(name: Labels.showPercentAs, hint: Labels.aboutWhole) {
      if isEditing {
        HousePicker(
          Labels.showPercentAs,
          selection: Binding {
            now.isWhole
          } set: { isWhole in
            model.change { try await $0.setWhole($1, isWhole: isWhole) }
          }
        ) { ForEach(Array(zip([true, false], now.roundings)), id: \.0) { Text($1).tag($0) } }
        .labelsHidden()
        .fixedSize()
      } else {
        Text(now.roundings[now.isWhole ? 0 : 1])
      }
    }
  }
}

/// Each category's share. While it is edited, a line between two can be dragged, or moved with the arrow keys
/// (features/class-settings/web/WeightBar.tsx).
private struct WeightBar: View {
  let model: GradingModel
  let categories: [Door.WeightedCategory]
  let isEditing: Bool
  @State private var width: CGFloat = 1
  @FocusState private var focus: Int?
  private let space = "weight-bar"

  var body: some View {
    let total = categories.map(\.weight).reduce(0, +)
    if total > 0 {
      VStack(alignment: .leading, spacing: Look.space2) {
        // Over a bar as wide as there is room for: the shares' own widths would hold the page as wide as it once was.
        Color.clear.frame(height: 32).overlay(alignment: .leading) {
          HStack(spacing: 0) {
            ForEach(Array(categories.enumerated()), id: \.element.id) { at, each in
              let name = name(of: each)
              HStack(spacing: 6) {
                Text(name)
                Text("\(each.weight.formatted())%")
              }
              .font(.system(size: Look.textXs, weight: .semibold))
              .lineLimit(1)
              .foregroundStyle(at.isMultiple(of: 2) ? Look.onFill : Look.btnTintText)
              .frame(width: width * each.weight / total)
              .frame(maxHeight: .infinity)
              .background(at.isMultiple(of: 2) ? Look.activeFill : Look.btnTint)
              .clipped()
              .help("\(name) \(each.weight.formatted())%")
            }
          }
        }
        .clipShape(.rect(cornerRadius: 6))
        .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = max($0, 1) }
        .overlay(alignment: .topLeading) {
          if isEditing { ForEach(Array(categories.indices.dropLast()), id: \.self) { line($0, total) } }
        }
        .coordinateSpace(.named(space))
        if isEditing, categories.count > 1 { Hint(Labels.dragLine) }
      }
    }
  }

  private func name(of each: Door.WeightedCategory) -> String {
    let name = each.name.trimmingCharacters(in: .whitespaces)
    return name.isEmpty ? Labels.unnamed : name
  }

  private func line(_ at: Int, _ total: Double) -> some View {
    let (one, other) = (categories[at], categories[at + 1])
    let before = categories[..<at].map(\.weight).reduce(0, +)
    return RoundedRectangle(cornerRadius: 3)
      .fill(Look.surface)
      .strokeBorder(focus == at ? Look.active : Look.text2, lineWidth: focus == at ? 2 : 1.5)
      .frame(width: 6, height: 40)
      .frame(width: 24)
      .contentShape(.rect)
      .pointerStyle(.columnResize)
      .focusable()
      .focusEffectDisabled()
      .focused($focus, equals: at)
      .onKeyPress(keys: [.leftArrow, .rightArrow, .upArrow, .downArrow]) { press in
        guard press.modifiers.isDisjoint(with: [.command, .option, .control]) else { return .ignored }
        let way = press.key == .rightArrow || press.key == .upArrow ? 1.0 : -1
        split(at, one.weight + way * (press.modifiers.contains(.shift) ? 5 : 1))
        return .handled
      }
      .gesture(
        DragGesture(minimumDistance: 1, coordinateSpace: .named(space))
          .onChanged { split(at, $0.location.x / width * total - before) }
      )
      .accessibilityElement()
      .accessibilityLabel("Between \(one.name) and \(other.name)")
      .accessibilityValue("\(one.name) \(one.weight.formatted())%, \(other.name) \(other.weight.formatted())%")
      .accessibilityAdjustableAction { split(at, one.weight + ($0 == .increment ? 1 : -1)) }
      .offset(x: width * (before + one.weight) / total - 12, y: -4)
  }

  private func split(_ at: Int, _ weight: Double) {
    model.change { try await $0.splitWeights($1, at: Double(at), weight: weight) }
  }
}
