import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// The student's own last comment on what a criterion asks, from earlier work, to read above the box.
struct UnderLastTime: ViewModifier {
  private struct Read {
    let cell: Door.Cell
    let last: Rules.LastTime?
  }

  let rules: Rules
  /// Nil for a box that says nothing of last time.
  let cell: Door.Cell?
  let rowId: Door.RowId?
  @State private var read: Read?

  func body(content: Content) -> some View {
    // The task is on what is always drawn: on an empty Group it never runs.
    VStack(alignment: .leading, spacing: Look.space1) {
      if let read, read.cell == cell, let last = read.last {
        Text("\(Text(last.label).bold()) \(last.words)")
          .font(.system(size: Look.textSm))
          .foregroundStyle(Look.text2)
          .lineLimit(2)
          .help(last.words)
      }
      content
    }
    .task(id: cell) {
      guard let cell, let rowId else { return }
      let last = (try? await rules.lastTime(cell, rowId: rowId)) ?? nil
      if !Task.isCancelled { read = Read(cell: cell, last: last) }
    }
  }
}

/// Same As and the Comment Bank, under a comment's box: words to press instead of typing. The keyboard stays in the box
/// (features/grader/web/OfferedBox.tsx).
struct CommentOffers: View {
  private struct Asked: Equatable {
    let version: Int
    let shown: Rules.GraderShown
    let text: String
  }

  let grader: Grader
  let box: Grader.Box
  /// Nil for the Overall Comment.
  let rowId: Door.RowId?
  @State private var others: [Rules.SameAs] = []
  @State private var bank: Rules.CommentBank?
  /// Add to Bank has just put what is typed there.
  @State private var isAdded = false
  @State private var isOpen = false

  private var text: String { grader.text(in: box) }
  private var hasBank: Bool { bank.map { $0.canAdd || $0.levels.contains { !$0.picks.isEmpty } } ?? false }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      if !others.isEmpty {
        row(Labels.sameAs) {
          Text(Labels.sameAs).foregroundStyle(Look.text2)
          ForEach(others, id: \.text) { pick($0.text, who: $0.who) }
        }
      }
      if hasBank, let bank {
        row(Labels.bank) {
          Button {
            isOpen = true
          } label: {
            HStack(spacing: 2) {
              Text(Labels.bank)
              Image(systemName: "chevron.down").imageScale(.small)
            }
          }
          .buttonStyle(.plain)
          .foregroundStyle(Look.text2)
          .popover(isPresented: $isOpen, arrowEdge: .bottom) {
            BankList(
              levels: bank.levels.map { BankShelf(name: $0.name, level: $0.level, picks: $0.picks) }, pick: put
            ) {
              isOpen = false
              grader.editRubric()
            }
          }
          ForEach(bank.offers, id: \.text) { pick($0.text, count: $0.count) }
          if bank.canAdd || isAdded { add }
        }
      }
    }
    .font(.system(size: Look.textSm))
    .task(id: Asked(version: grader.desk.version, shown: grader.shown, text: text)) { await read() }
  }

  private func row(_ name: String, @ViewBuilder _ parts: () -> some View) -> some View {
    HStack(spacing: Look.space2, content: parts)
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(name)
  }

  private func read() async {
    let (rules, cell, text) = (grader.rules, grader.shown.cell, text)
    let bank = (try? await rules.bankAt(cell, rowId: rowId, typed: text)) ?? nil
    var others: [Rules.SameAs] = []
    if let rowId, text.allSatisfy(\.isWhitespace) { others = (try? await rules.sameAs(cell, rowId: rowId)) ?? [] }
    guard !Task.isCancelled, cell == grader.shown.cell else { return }
    (self.bank, self.others) = (bank, others)
    // Until there are new words again.
    if bank?.found.isEmpty != true { isAdded = false }
    if grader.focus == .box(box) { grader.offered = others.map(\.text) + (bank?.offers ?? []).map(\.text) }
  }

  /// Words to press, each cut to its part of the line.
  private func pick(_ words: String, who: String = "", count: String = "") -> some View {
    Button {
      put(words)
    } label: {
      HStack(spacing: Look.space1) {
        Text("\(Text(who.isEmpty ? "" : "\(who): ").bold())\(words)").lineLimit(1)
        if !count.isEmpty { Text(count).foregroundStyle(Look.text3).fixedSize() }
      }
      .padding(.horizontal, Look.space2)
      .frame(height: 24)
      .background(grader.grey == words ? Look.activeLight : Look.controlFill, in: .rect(cornerRadius: Look.radiusSm))
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .help(words)
    .onHover { isOver in
      if text.isEmpty, grader.focus == .box(box) { grader.grey = isOver ? words : "" }
    }
  }

  private var add: some View {
    Button {
      Task {
        let refused = (try? await grader.rules.bankAdded(grader.shown.cell, rowId: rowId, typed: text)) ?? nil
        grader.tell(refused)
        isAdded = refused == nil
      }
    } label: {
      Label(isAdded ? Labels.inTheBank : Labels.addToBank, systemImage: isAdded ? "checkmark" : "plus")
    }
    .controlSize(.small)
    .disabled(isAdded)
    .fixedSize()
  }

  private func put(_ offer: String) {
    isOpen = false
    Task {
      guard let words = try? await grader.rules.withOffer(text, found: bank?.found ?? "", offer: offer) else { return }
      grader.take(words, in: box)
    }
  }
}

/// Kept comments, under their level's name.
struct BankShelf {
  let name: String
  let level: Double
  let picks: [Rules.BankOffer]
}

/// Every kept comment in full, by level, to search and pick from.
struct BankList: View {
  let levels: [BankShelf]
  let pick: (String) -> Void
  /// Opens the rubric to change them.
  var edit: (() -> Void)?
  @State private var search = ""
  @FocusState private var isSearching: Bool

  private func found(_ level: BankShelf) -> [Rules.BankOffer] {
    search.isEmpty ? level.picks : level.picks.filter { $0.text.localizedCaseInsensitiveContains(search) }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if levels.allSatisfy(\.picks.isEmpty) {
        Text(Labels.bankEmpty).foregroundStyle(Look.text2)
      } else {
        TextField(Labels.searchBank, text: $search).textFieldStyle(.roundedBorder).focused($isSearching)
        ScrollView {
          LazyVStack(alignment: .leading, spacing: 2) {
            ForEach(levels.filter { !found($0).isEmpty }, id: \.name) { level in
              if !level.name.isEmpty {
                Text(level.name)
                  .font(.system(size: Look.textSm, weight: .semibold))
                  .foregroundStyle(Look.level(level.level))
                  .padding(.top, Look.space2)
                  .accessibilityAddTraits(.isHeader)
              }
              ForEach(found(level), id: \.text) { line($0) }
            }
          }
        }
      }
      if let edit { Button(Labels.editComments, action: edit).buttonStyle(.link) }
    }
    .padding(Look.space3)
    .frame(width: 520)
    .frame(maxHeight: 340)
    .onAppear { isSearching = true }
  }

  private func line(_ one: Rules.BankOffer) -> some View {
    Button {
      pick(one.text)
    } label: {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        Text(one.text).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
        Text(one.count).font(.system(size: Look.textXs)).foregroundStyle(Look.text3)
      }
      .padding(.horizontal, Look.space2)
      .padding(.vertical, Look.space1)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
  }
}
