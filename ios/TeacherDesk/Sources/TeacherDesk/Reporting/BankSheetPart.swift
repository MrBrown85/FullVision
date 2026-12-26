import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// Every sentence for this student, a part at a time. Each is added, and none takes another's place
/// (features/reporting/web/BankSheet.tsx).
struct BankSheet: View {
  let model: WriteCommentsModel
  let place: Rules.CommentPlace
  /// The Required part a sentence is wanted for, '' for none.
  let step: String
  @State private var ask: Rules.BankAsk
  /// How many sentences come before the next one put in. -1 for each's usual place.
  @State private var gap: Double
  @State private var shown: Rules.BankDrawn?
  @State private var turned: [String: Bool] = [:]
  @State private var own: Rules.OwnDraft?
  /// One of the teacher's own just kept, whose case opens on it.
  @State private var kept = ""
  /// The sentence whose Use has the keyboard.
  @FocusState private var onUse: String?
  @State private var parts: [Rules.BankPartNamed] = []
  @State private var height = 420.0
  @State private var from: Double?
  @Environment(\.shutsBox) private var dismiss

  private static let least = 160.0

  private struct Asked: Equatable {
    let version: Int
    let ask: Rules.BankAsk
    let gap: Double
  }

  init(model: WriteCommentsModel, place: Rules.CommentPlace, part: Rules.BankPart, gap: Double, step: String = "") {
    (self.model, self.place, self.step) = (model, place, step)
    _ask = State(initialValue: Rules.BankAsk(part: part, isAll: false, search: ""))
    _gap = State(initialValue: gap)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack {
        BoxTitle(model.shown?.bankTitle ?? Labels.commentBank)
        Spacer()
        Button(Labels.done) { dismiss() }.buttonStyle(.main)
      }
      if let goes = shown?.goes, !goes.isEmpty { Text(goes) }
      bar
      writeOwn
      ScrollViewReader { scroll in
        ScrollView { list.frame(maxWidth: .infinity, alignment: .leading) }
          .onChange(of: kept) { _, id in
            Task {
              try? await Task.sleep(for: .milliseconds(200))
              scroll.scrollTo(id, anchor: .center)
              onUse = id
            }
          }
      }
      .frame(height: height)
      .onSurface(10, edge: Look.border)
      .clipShape(.rect(cornerRadius: 10))
      edge
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .padding(.horizontal, Look.space6)
    .padding(.top, Look.space4)
    .padding(.bottom, Look.space5)
    .frame(width: 820)
    .overlay(alignment: .bottom) { CommentMessage(model: model) }
    .onExitCommand { dismiss() }
    .task { parts = (try? await model.rules.readBankParts()) ?? [] }
    .task { height = max(Self.least, (try? await model.desk.door.readBankHeight()) ?? height) }
    .task(id: Asked(version: model.desk.version, ask: ask, gap: gap)) {
      // The list follows once typing rests.
      if !ask.search.isEmpty { try? await Task.sleep(for: .milliseconds(120)) }
      guard !Task.isCancelled else { return }
      let read = try? await model.rules.readBankSheet(place, name: model.studentName, wanted: ask, gap: gap)
      if !Task.isCancelled, let read { shown = read }
    }
  }

  @ViewBuilder private var bar: some View {
    Segments(Labels.part, selection: $ask.part) {
      ForEach(parts, id: \.id) { Text($0.name).tag($0.id) }
    }
    .labelsHidden()
    HStack(spacing: Look.space3) {
      SearchField(
        label: Labels.searchSentences, hint: Labels.searchSentences, text: $ask.search, takesKeyboard: true)
      Segments(Labels.whichSentences, selection: $ask.isAll) {
        Text(shown?.fits ?? "").tag(false)
        Text(shown?.all ?? Labels.all).tag(true)
      }
      .labelsHidden()
      .fixedSize()
    }
  }

  @ViewBuilder private var writeOwn: some View {
    if let own {
      OwnBox(place: place, start: .begun(own), model: model) {
        self.own = nil
      } onKept: { id, part in
        ask = Rules.BankAsk(part: part, isAll: true, search: "")
        kept = id
      }
      .id(ask.part)
    } else {
      GoButton(Labels.writeOwn) {
        Task {
          own =
            (try? await model.rules.ownBegunOnSheet(place, part: ask.part, firstCase: shown?.firstCase ?? "")) ?? nil
        }
      }
      .help(Labels.writeForBankTip)
    }
  }

  @ViewBuilder private var list: some View {
    if let shown {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(shown.cases, id: \.id) { one in
          if one.id != shown.cases.first?.id { Look.dividerSubtle.frame(height: 1) }
          let isSearch = !ask.search.trimmingCharacters(in: .whitespaces).isEmpty
          let key = "\(ask.part)|\(isSearch ? "search:" : "")\(one.id)"
          let isOpen = turned[key] ?? (isSearch || one.isOwn || one.lines.contains { $0.line.id == kept })
          BankCasePart(of: one, isOpen: isOpen, turn: { turned[key] = !isOpen }, line: line)
        }
        if !shown.nothing.isEmpty { Text(shown.nothing).padding(Look.space4) }
        if !shown.elsewhere.isEmpty {
          Wrapping(across: Look.space3, down: Look.space1) {
            Text("Matches elsewhere:")
            ForEach(shown.elsewhere, id: \.part) { found in
              GoButton("\(found.name) (\(Int(found.count)))") {
                ask = Rules.BankAsk(part: found.part, isAll: true, search: ask.search)
              }
            }
          }
          .padding([.horizontal, .bottom], Look.space4)
        }
        if !shown.nowhere.isEmpty { Text(shown.nowhere).padding([.horizontal, .bottom], Look.space4) }
      }
    }
  }

  private func line(_ drawn: Rules.BankLineDrawn) -> some View {
    let line = drawn.line
    return HStack(spacing: Look.space2) {
      Text(line.text).font(.system(size: Look.textBase)).fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
      if line.isYours { WordChip(line.isForAny ? Labels.forAny : Labels.yours, .own) }
      if line.uses > 0 { WordChip("\(Int(line.uses))", tip: drawn.usedIn) }
      if line.isIn {
        WordChip(Labels.inTheComment, .own)
        Button(Labels.remove) { takeOut(line) }.help(shown?.takeOutTip ?? "").accessibilityLabel(Labels.takeOut)
      } else {
        Button(Labels.useIt) { put(line) }.help(drawn.putTip).focused($onUse, equals: line.id)
      }
      if line.isYours {
        Button(Labels.deleteOwn, systemImage: "xmark") {
          model.press { rules, _ in try await rules.ownDropped(line.id) }
        }
        .labelStyle(.iconOnly)
        .buttonStyle(.quiet)
        .controlSize(.small)
        .help(Labels.deleteOwnTip)
      }
    }
    .buttonStyle(.grey)
    .padding(.leading, Look.space6)
    .padding(.trailing, Look.space3)
    .padding(.vertical, 7)
    .background(line.isIn ? Look.activeLight : .clear)
    .id(line.id)
  }

  private func put(_ line: Rules.BankSentenceShown) {
    let (part, at) = (ask.part, gap)
    model.press { try await $0.bankPut($1, part: part, line: line, gap: at, step: step) }
    if gap >= 0 { gap += 1 }
  }

  private func takeOut(_ line: Rules.BankSentenceShown) {
    let part = ask.part
    model.press { try await $0.bankTakenOut($1, part: part, line: line) }
    if gap > 0 { gap -= 1 }
  }

  /// The lower edge drags to make the list taller, or moves with the arrow keys. It stays so on this Mac.
  private var edge: some View {
    Capsule().fill(Look.dividerHeavy).frame(width: 44, height: 4)
      .frame(maxWidth: .infinity, minHeight: 14)
      .contentShape(.rect)
      .pointerStyle(.rowResize)
      .gesture(
        DragGesture(minimumDistance: 1, coordinateSpace: .global)
          .onChanged { drag in
            if from == nil { from = height }
            resize(to: (from ?? height) + drag.translation.height)
          }
          .onEnded { _ in from = nil }
      )
      .focusable()
      .onKeyPress(.upArrow) { step(-24) }
      .onKeyPress(.downArrow) { step(24) }
      .help(Labels.resizeTip)
      .accessibilityElement()
      .accessibilityLabel(Labels.resize)
      .accessibilityValue("\(Int(height))")
      .accessibilityAdjustableAction { _ = step($0 == .increment ? 24 : -24) }
  }

  private func step(_ by: Double) -> KeyPress.Result {
    resize(to: height + by)
    return .handled
  }

  private func resize(to: Double) {
    let most = max(Self.least, (NSScreen.main?.visibleFrame.height ?? 900) - 360)
    height = max(Self.least, min(most, to))
    let saved = height
    Task { try? await model.desk.door.saveBankHeight(saved) }
  }
}

private struct BankCasePart<Line: View>: View {
  let of: Rules.BankCaseDrawn
  let isOpen: Bool
  let turn: () -> Void
  @ViewBuilder let line: (Rules.BankLineDrawn) -> Line
  @State private var isOver = false
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    Button(action: turn) {
      HStack(spacing: Look.space2) {
        Drawing.chevron
          .rotationEffect(.degrees(isOpen ? 0 : -90))
          .animation(isStill ? nil : Look.easeOut(Look.durationMicro), value: isOpen)
        Text(of.name).fontWeight(.semibold)
        Spacer(minLength: 0)
        Text("\(of.lines.count)").foregroundStyle(Look.text2)
      }
      .padding(.horizontal, Look.space3)
      .padding(.vertical, 9)
      .background(isOver ? Look.overlayHover : .clear)
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .onHover { isOver = $0 }
    .accessibilityValue(isOpen ? "expanded" : "collapsed")
    if isOpen {
      ForEach(of.lines, id: \.line.id) { drawn in
        Look.dividerSubtle.frame(height: 1)
        line(drawn)
      }
      if of.lines.isEmpty {
        Text(Labels.noneYet).foregroundStyle(Look.text2).padding(.leading, Look.space6).padding(.bottom, Look.space2)
      }
    }
  }
}
