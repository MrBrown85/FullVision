import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// A row for each competency with work, with a tick for each student (features/dashboard/web/CurricularRows.tsx).
struct CurricularRows: View {
  let tile: Rules.CompetenciesTile
  let page: DashboardModel

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if !tile.noCurricular.isEmpty { NothingListed(words: tile.noCurricular) }
      if tile.span == .term, !tile.folders.isEmpty {
        Text(Labels.yearSoFar)
          .font(.system(size: Look.textSm))
          .foregroundStyle(Look.text2)
          .padding(.bottom, Look.space2)
      }
      ForEach(Array(tile.folders.enumerated()), id: \.offset) { index, folder in
        if !folder.name.isEmpty {
          Text(folder.name)
            .font(.system(size: Look.textSm, weight: .bold))
            .padding(.top, index == 0 ? 0 : Look.space3)
            .padding(.bottom, Look.space1)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
            .accessibilityAddTraits(.isHeader)
        }
        ForEach(folder.rows) { CompetencyRow(row: $0, page: page) }
      }
      NotCovered(key: "curricular", says: tile.notAssessed, page: page) { index in
        Button {
          page.desk.makeAssessment(for: [tile.notAssessedIds[index]])
        } label: {
          UnderlinedWords(words: tile.notAssessed.names[index], lines: 2).multilineTextAlignment(.leading)
        }
        .buttonStyle(.plain)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct CompetencyRow: View {
  let row: Rules.CurricularRow
  let page: DashboardModel

  var body: some View {
    VStack(spacing: 5) {
      HStack(spacing: Look.space3) {
        Button {
          page.openGradebook(on: row.id)
        } label: {
          UnderlinedWords(words: row.name).fontWeight(.semibold)
        }
        .buttonStyle(.plain)
        .pointerStyle(.link)
        .help(row.name)
        // The name has the room first: shared with the space beside it, it was cut at half the row.
        .layoutPriority(1)
        Spacer(minLength: 0)
        // One assessment is thin coverage.
        let isThin = row.count == 1
        Text("\(Int(row.count))")
          .fontWeight(.bold)
          .monospacedDigit()
          .foregroundStyle(isThin ? Look.score2Text : Look.text)
          .padding(.horizontal, isThin ? 7 : 0)
          .padding(.vertical, isThin ? 1 : 0)
          .background(isThin ? Look.score2Bg : .clear, in: .rect(cornerRadius: 6))
          .fixedSize()
      }
      .font(.system(size: Look.textMd))
      Ticks(row: row, page: page)
    }
    .padding(.vertical, 7)
  }
}

/// One tick for each student, in their level's colour: they share the row's whole width. Pointing at one names the
/// student. A press opens the list of students at that level, or with no mark, that student's page.
private struct Ticks: View {
  private static let height: CGFloat = 12
  private static let gap: CGFloat = 2
  /// A press this far above or below still counts.
  private static let reach: CGFloat = 6

  let row: Rules.CurricularRow
  let page: DashboardModel
  @State private var width: CGFloat = 0
  @State private var over: Int?
  /// The tick the keyboard is on.
  @State private var stop = 0
  @FocusState private var hasKeyboard: Bool
  @State private var open: Rules.Tick?
  /// The tick whose list has just closed: a press on it closes the list, and must not open it again.
  @State private var closed: (tick: Rules.Tick, at: Date)?

  private var ticks: [Rules.Tick] { row.ticks }
  private var each: CGFloat {
    max(1, (width - Self.gap * CGFloat(ticks.count - 1)) / CGFloat(max(1, ticks.count)))
  }
  private func box(_ index: Int) -> CGRect {
    CGRect(x: CGFloat(index) * (each + Self.gap), y: Self.reach, width: each, height: Self.height)
  }
  private func index(at point: CGPoint) -> Int? {
    let index = Int(point.x / (each + Self.gap))
    return ticks.indices.contains(index) ? index : nil
  }

  var body: some View {
    let pointed = open == nil ? over ?? (hasKeyboard ? stop : nil) : nil
    Canvas { [each, isLit = pointed ?? -1] canvas, _ in
      for index in ticks.indices { draw(index, each, isRinged: index == isLit || ticks[index] == open, on: canvas) }
    }
    .frame(height: Self.height + 2 * Self.reach)
    // Their rings go past the row's ends.
    .padding(.horizontal, -4)
    .contentShape(.rect)
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      width = $0
    }
    .onContinuousHover { place in
      if case .active(let point) = place { over = index(at: point) } else { over = nil }
    }
    .onTapGesture { point in if let index = index(at: point) { press(ticks[index]) } }
    .background {
      RestingCard(at: pointed.filter(ticks.indices.contains).map(box)) {
        if let pointed { RestingTip(words: ticks[pointed].words) }
      }
    }
    .popover(
      item: $open,
      attachmentAnchor: .rect(.rect(open.flatMap(ticks.firstIndex).map(box) ?? .zero)), arrowEdge: .bottom
    ) { tick in
      LevelListPart(row: row, tick: tick, page: page) { open = nil }
    }
    .onChange(of: open) { was, now in if let was, now == nil { closed = (was, .now) } }
    .focusable()
    .focusEffectDisabled()
    .focused($hasKeyboard)
    .onKeyPress(keys: [.leftArrow, .rightArrow]) { key in
      stop = max(0, min(ticks.count - 1, stop + (key.key == .leftArrow ? -1 : 1)))
      return .handled
    }
    .onKeyPress(keys: [.return, .space], phases: .down) { _ in
      guard ticks.indices.contains(stop) else { return .ignored }
      press(ticks[stop])
      return .handled
    }
    .padding(.vertical, -Self.reach)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(row.name)
    .accessibilityChildren {
      ForEach(ticks, id: \.studentId) { tick in Button(tick.words) { press(tick) } }
    }
  }

  private func draw(_ index: Int, _ each: CGFloat, isRinged: Bool, on canvas: GraphicsContext) {
    let left = 4 + CGFloat(index) * (each + Self.gap)
    let (tick, box) = (ticks[index], CGRect(x: left, y: Self.reach, width: each, height: Self.height))
    if isRinged {
      canvas.fill(Path(roundedRect: box.insetBy(dx: -2, dy: -2), cornerRadius: 4), with: .color(Look.text))
    }
    let shape = Path(roundedRect: box, cornerRadius: 2.5)
    canvas.fill(shape, with: .color(tick.level > 0 ? Look.level(tick.level) : Look.surface))
    guard tick.level == 0, !isRinged else { return }
    canvas.stroke(
      Path(roundedRect: box.insetBy(dx: 0.75, dy: 0.75), cornerRadius: 2), with: .color(Look.text), lineWidth: 1.5)
  }

  private func press(_ tick: Rules.Tick) {
    guard tick.level > 0 else { return page.openStudent(tick.studentId, tab: .comps) }
    if let closed, closed.tick == tick, Date.now.timeIntervalSince(closed.at) < 0.4 { return }
    over = nil
    open = open == tick ? nil : tick
  }
}

extension Rules.Tick: @retroactive Identifiable {
  public var id: Door.StudentId { studentId }
}

extension Optional {
  fileprivate func filter(_ isWanted: (Wrapped) -> Bool) -> Wrapped? { flatMap { isWanted($0) ? $0 : nil } }
}

/// The students at a tick's level, with what would move them on. It closes once no one is there.
private struct LevelListPart: View {
  let row: Rules.CurricularRow
  let tick: Rules.Tick
  let page: DashboardModel
  let close: () -> Void
  @State private var list: Rules.LevelList?

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if let list {
        HStack {
          Text(list.title).fontWeight(.semibold).accessibilityAddTraits(.isHeader)
          Spacer(minLength: Look.space2)
          CloseButton(press: close)
        }
        if !list.nextStep.isEmpty {
          Text("\(Text(Labels.sharedNextStep).fontWeight(.semibold)) \(list.nextStep)")
            .fixedSize(horizontal: false, vertical: true)
        }
        ViewThatFits(in: .vertical) {
          students(list)
          ScrollView { students(list) }
        }
        Way(Labels.openTheseStudents) {
          close()
          page.openGradebook(on: row.id, students: list.students.map(\.id))
        }
      }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text)
    .padding(Look.space3)
    .frame(width: 320, alignment: .leading)
    .frame(minHeight: 60, maxHeight: 420)
    .task(id: page.desk.version) {
      let level = "\(Int(tick.level))"
      do {
        let now = try await page.desk.door.rules.readLevelList(page.classId, competencyId: row.id, level: level)
        guard !Task.isCancelled else { return }
        if let now { list = now } else { close() }
      } catch {}  // The engine has stopped: the page is going.
    }
  }

  private func students(_ list: Rules.LevelList) -> some View {
    Wrapping(across: 6, down: 6) {
      ForEach(list.students) { student in
        Button {
          close()
          page.openStudent(student.id, tab: .comps)
        } label: {
          Text("\(student.name) \(Text(student.text).bold())")
            .fontWeight(.semibold)
            .foregroundStyle(Look.scoreWords(tick.level))
            .padding(.horizontal, Look.space2)
            .padding(.vertical, 3)
            .background(Look.scoreBg(tick.level), in: .rect(cornerRadius: 6))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
