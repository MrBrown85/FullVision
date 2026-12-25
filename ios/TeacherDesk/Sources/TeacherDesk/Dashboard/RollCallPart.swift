import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The whole class for one assessment, read down the columns, in class-list order (features/dashboard/web/RollCall.tsx).
struct RollCallPart: View {
  let inbox: Rules.InboxShown
  let row: RowModel
  /// The students picked out, and the assessment they were picked on.
  @State private var only: (mark: Rules.RollMark, on: Door.AssessmentId)?

  var body: some View {
    if let roll = inbox.roll, let now = roll.now {
      let mark = only.flatMap { only in
        only.on == now.id && roll.names.contains { $0.mark == only.mark } ? only.mark : nil
      }
      VStack(alignment: .leading, spacing: Look.space3) {
        bar(roll, now, mark)
        RollNames(roll: roll, now: now, mark: mark, columns: Int(inbox.rollColumns), row: row).id(now.id)
      }
      .padding(.top, Look.space3)
    } else {
      Text(Labels.nothingTaking)
        .font(.system(size: Look.textBase, weight: .semibold))
        .foregroundStyle(Look.text2)
        .padding(.vertical, 22)
        .padding(.horizontal, Look.space1)
    }
  }

  private func bar(_ roll: Rules.RollShown, _ now: Rules.RollAssessment, _ mark: Rules.RollMark?) -> some View {
    Wrapping(across: Look.space2, down: Look.space2) {
      HStack(spacing: Look.space2) {
        step(to: roll.newer, "chevron.left", Labels.previous)
        HousePicker(
          Labels.assessment,
          selection: Binding {
            now.id
          } set: {
            row.pickRoll($0)
          }
        ) {
          ForEach(roll.assessments) { each in
            Text(each.toGrade > 0 ? "\(each.title) · \(Int(each.toGrade)) \(Labels.toGrade)" : each.title).tag(each.id)
          }
        }
        .labelsHidden()
        .frame(maxWidth: 320)
        .fixedSize()
        step(to: roll.older, "chevron.right", Labels.next)
      }
      HStack(spacing: Look.space2) {
        key(.toGrade, Labels.toGrade, roll.counts.toGrade, mark, now.id)
        key(.returned, Labels.returned, roll.counts.returned, mark, now.id)
        key(.notIn, Labels.notIn, roll.counts.notIn, mark, now.id)
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Labels.pickOut)
    }
  }

  private func step(to id: Door.AssessmentId?, _ symbol: String, _ name: String) -> some View {
    Button {
      if let id { row.pickRoll(id) }
    } label: {
      Image(systemName: symbol)
    }
    .disabled(id == nil)
    .help(name)
    .accessibilityLabel(name)
  }

  /// How many, left out at 0. A press picks those out, and a second lets go.
  @ViewBuilder private func key(
    _ mark: Rules.RollMark, _ name: String, _ count: Double, _ chosen: Rules.RollMark?, _ id: Door.AssessmentId
  ) -> some View {
    if count > 0 {
      Toggle(
        isOn: Binding {
          chosen == mark
        } set: { isOn in
          only = isOn ? (mark, id) : nil
        }
      ) {
        HStack(spacing: Look.space2) {
          RollSheet(mark: mark, isSmall: true)
          Text("\(Int(count)) \(name)")
        }
      }
      .toggleStyle(.button)
    }
  }
}

/// The small sheet beside a name: lines for work to grade, a tick for returned, dashes for none in.
private struct RollSheet: View {
  let mark: Rules.RollMark
  var isSmall = false

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 3)
    ZStack {
      switch mark {
      case .toGrade:
        shape.strokeBorder(Look.active, lineWidth: 1.5)
        VStack(spacing: isSmall ? 2 : 4) {
          ForEach(0..<3) { _ in Look.active.frame(width: isSmall ? 7 : 11, height: 1.5) }
        }
      case .returned:
        shape.fill(Look.score3)
        Image(systemName: "checkmark").font(.system(size: isSmall ? 8 : 11, weight: .bold)).foregroundStyle(
          Look.surface)
      case .notIn: shape.strokeBorder(Look.text3, style: StrokeStyle(lineWidth: 1.5, dash: [3, 2.5]))
      case .plain: shape.strokeBorder(Look.text3, lineWidth: 1.5)
      }
    }
    .frame(width: isSmall ? 12 : 19, height: isSmall ? 16 : 25)
    .accessibilityHidden(true)
  }
}

/// The names are one stop for the Tab key, and the arrow keys, Home and End move among them.
private struct RollNames: View {
  let roll: Rules.RollShown
  let now: Rules.RollAssessment
  let mark: Rules.RollMark?
  let columns: Int
  let row: RowModel
  @FocusState private var hasKeyboard: Bool
  /// The name the keyboard is on, or was last.
  @State private var stop: Door.StudentId?
  @State private var menu = MenuUnder()

  private static let keys: [KeyEquivalent: String] = [
    .upArrow: "ArrowUp", .downArrow: "ArrowDown", .leftArrow: "ArrowLeft", .rightArrow: "ArrowRight", .home: "Home",
    .end: "End",
  ]

  private var at: Int { roll.names.firstIndex { $0.id == stop } ?? 0 }

  var body: some View {
    let rows = max(1, Int((Double(roll.names.count) / Double(columns)).rounded(.up)))
    ScrollViewReader { scroll in
      ScrollView {
        HStack(alignment: .top, spacing: 10) {
          ForEach(0..<columns, id: \.self) { column in
            VStack(spacing: 3) {
              ForEach(roll.names.dropFirst(column * rows).prefix(rows)) { name in
                RollNameCell(
                  name: name, isDim: mark != nil && name.mark != mark,
                  hasKeyboard: hasKeyboard && name.id == roll.names[at].id, now: now.id, row: row, menu: menu
                ) {
                  // The keyboard is on this name again once the Grader closes.
                  (stop, hasKeyboard) = (name.id, true)
                }
                .id(name.id)
              }
            }
            .frame(maxWidth: .infinity)
          }
        }
        .padding(2)
      }
      .onChange(of: stop) { if let stop { scroll.scrollTo(stop) } }
    }
    .contentShape(.focusEffect, .rect(cornerRadius: 9))
    .focusable()
    .focusEffectDisabled()
    .focused($hasKeyboard)
    .onKeyPress(keys: Set(Self.keys.keys)) { press in
      guard let key = Self.keys[press.key] else { return .ignored }
      go(key)
      return .handled
    }
    .onKeyPress(keys: [.return, .space], phases: .down) { _ in
      guard roll.names.indices.contains(at) else { return .ignored }
      open(roll.names[at])
      return .handled
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(now.title)
  }

  private func go(_ key: String) {
    let (from, count) = (Double(at), Double(roll.names.count))
    Task {
      let to = try? await row.desk.door.rules.rollStep(key, at: from, count: count, columns: Double(columns))
      if let to = to ?? nil, roll.names.indices.contains(Int(to)) { stop = roll.names[Int(to)].id }
    }
  }

  private func open(_ name: Rules.RollName) {
    guard name.mark == .notIn else { return row.gradeFromRoll(name.id, on: now.id) }
    menu.open(
      at: name.id.rawValue,
      [
        (Labels.onPaper, { row.markOnPaper(name.id, on: now.id) }),
        (Labels.addScan, { row.gradeFromRoll(name.id, on: now.id) }),
      ])
  }
}

/// One student, and where their work stands. A press grades it, or says what can be done for someone with nothing in.
private struct RollNameCell: View {
  let name: Rules.RollName
  let isDim: Bool
  let hasKeyboard: Bool
  let now: Door.AssessmentId
  let row: RowModel
  let menu: MenuUnder
  let onPress: () -> Void
  @State private var isOver = false

  var body: some View {
    Group {
      if name.mark == .notIn {
        NotInMenu(spoken: name.spoken) {
          row.markOnPaper(name.id, on: now)
        } scan: {
          row.gradeFromRoll(name.id, on: now)
        } label: {
          face
        }
        .background(MenuPlace(menu: menu, name: name.id.rawValue))
      } else {
        Button {
          onPress()
          row.gradeFromRoll(name.id, on: now)
        } label: {
          face
        }
        .buttonStyle(.plain)
        .help(name.spoken)
        .accessibilityLabel(name.spoken)
      }
    }
    .focusable(false)
    .onHover { isOver = $0 }
  }

  private var face: some View {
    let shape = RoundedRectangle(cornerRadius: 9)
    let isNotIn = name.mark == .notIn
    let edge = isOver || hasKeyboard ? Look.active : isNotIn ? Look.text3 : .clear
    return HStack(spacing: Look.space2) {
      RollSheet(mark: name.mark).opacity(isDim ? 0.55 : 1)
      Text(name.name)
        .font(.system(size: Look.textBase, weight: name.mark == .toGrade && !isDim ? .bold : .regular))
        .foregroundStyle(isDim ? Look.text2 : Look.text)
        .lineLimit(1)
      Spacer(minLength: 0)
    }
    .padding(.horizontal, 7)
    .frame(height: 38)
    .background(isNotIn ? Look.surface : name.mark == .toGrade ? Look.activeLight : Look.bg, in: shape)
    .overlay {
      shape.strokeBorder(
        edge, style: StrokeStyle(lineWidth: hasKeyboard ? 2.5 : 1.5, dash: isNotIn && !hasKeyboard ? [4, 3] : []))
    }
    .contentShape(shape)
  }
}
