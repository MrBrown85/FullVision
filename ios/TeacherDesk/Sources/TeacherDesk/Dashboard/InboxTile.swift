import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.DashboardLabels

/// The work waiting for the teacher: To Grade in stacks, or Roll Call for one assessment (features/dashboard/web/Inbox.tsx).
/// Files can be dropped on it.
struct InboxTile: View {
  static let name = "inbox"

  let inbox: Rules.InboxShown
  let questions: [Rules.AskedLine]
  let height: CGFloat
  let row: RowModel

  private var hasCards: Bool { inbox.stacks != nil }
  private var isOverStacks: Bool { row.isOver && inbox.mode == .stacks && hasCards }

  var body: some View {
    let sides = inbox.isLine ? 0 : Look.space4
    DashboardTile(
      height: height, padding: EdgeInsets(top: sides, leading: Look.space5, bottom: sides, trailing: Look.space5)
    ) {
      VStack(alignment: .leading, spacing: 0) {
        InboxHead(inbox: inbox, row: row)
        if !inbox.isLine { content.frame(maxHeight: .infinity, alignment: .top) }
      }
      .frame(maxHeight: .infinity)
    }
    .coordinateSpace(.named(Self.name))
    .onDrop(of: [.fileURL], delegate: InboxDrop(row: row))
    .accessibilityLabel(Labels.inbox)
  }

  private var content: some View {
    VStack(alignment: .leading, spacing: 0) {
      if !questions.isEmpty {
        QuestionLines(questions: questions, lines: Int(inbox.lines), more: inbox.moreQuestions, page: row.page)
      }
      under.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
    .overlay {
      if isOverStacks {
        WorkPlaces(inbox: inbox, row: row, isForFiles: true).background(Look.surface)
      } else if inbox.mode == .rollcall, row.isOver {
        DropCover(words: inbox.dropWords, takes: inbox.dropOn != nil)
      }
    }
  }

  @ViewBuilder private var under: some View {
    if row.isAdding {
      WorkPlaces(inbox: inbox, row: row, isForFiles: false, close: row.stopAdding)
    } else if inbox.mode == .rollcall {
      RollCallPart(inbox: inbox, row: row)
    } else if let fit = inbox.stacks {
      StacksPart(inbox: inbox, fit: fit, height: height - asked, row: row)
    } else if !inbox.view.unsure.isEmpty {
      Text(inbox.view.unsure).font(.system(size: Look.textBase)).padding(.top, Look.space3)
    } else {
      VStack(alignment: .leading, spacing: 0) {
        if !questions.isEmpty, let next = inbox.next {
          HStack(spacing: Look.space1) {
            Text("\(Labels.nextTaking) \(next.words)").font(.system(size: Look.textBase)).lineLimit(1)
            WayOut(Labels.workWall, size: Look.textBase, to: row.page.assignment(next.assessmentId))
          }
          .padding(.top, Look.space3)
        }
        WorkPlaces(inbox: inbox, row: row, isForFiles: row.isOver)
      }
    }
  }

  /// What the questions take of the tile.
  private var asked: CGFloat { questions.isEmpty ? 0 : 12 + inbox.lines * 48 }
}

/// Its name, the switch, and what to do with what waits.
private struct InboxHead: View {
  let inbox: Rules.InboxShown
  let row: RowModel
  @Environment(\.openURL) private var openURL
  @FocusState private var isOnAdd: Bool

  private var isToGrade: Bool { inbox.mode == .stacks }

  var body: some View {
    // Short of room, the way to Assignments gives way first.
    ViewThatFits(in: .horizontal) {
      line(hasWay: true)
      line(hasWay: false)
    }
    .frame(height: 32)
    // Closed again, the keyboard is back on Add Work.
    .onChange(of: row.isAdding) { if !row.isAdding { isOnAdd = true } }
  }

  private func line(hasWay: Bool) -> some View {
    HStack(spacing: Look.space3) {
      TileTitle(words: Labels.inbox, size: Look.textXl, weight: .bold)
      Picker(
        Labels.inboxShows,
        selection: Binding {
          inbox.mode
        } set: {
          row.show($0)
        }
      ) {
        Text(Labels.toGrade).tag(Rules.InboxView.stacks)
        Text(Labels.rollCall).tag(Rules.InboxView.rollcall)
      }
      .pickerStyle(.segmented)
      .labelsHidden()
      .fixedSize()
      if isToGrade, !inbox.more.isEmpty {
        WayOut(inbox.more, to: row.page.toGrade).accessibilityLabel(inbox.spokenMore).fixedSize()
      }
      if isToGrade, inbox.view.isQuiet {
        Label(Labels.allCaughtUp, systemImage: "checkmark")
          .font(.system(size: Look.textBase, weight: .semibold))
          .foregroundStyle(Look.score3Text)
          .fixedSize()
      }
      if inbox.isLine { WaitingChips(chips: inbox.chips, row: row) } else { Spacer(minLength: 0) }
      acts
      if hasWay { Way(Labels.toAssignments) { row.page.openAssignments() }.fixedSize() }
    }
  }

  @ViewBuilder private var acts: some View {
    Button(Labels.addWork) { row.startAdding() }.focused($isOnAdd).fixedSize()
    if isToGrade {
      switch inbox.view.button {
      case .start: Button(Labels.startGrading) { Task { await row.page.startGrading(openURL) } }.fixedSize()
      case .returnAll: ReturnButton(words: inbox.view.returnAll, isSolid: true) { row.page.giveBack(nil) }
      case .none: EmptyView()
      }
    }
  }
}

/// Who to ask after, when nothing waits. Each opens Roll Call. The last is left out where there is no room for it, and a
/// title is cut before its count is.
private struct WaitingChips: View {
  let chips: [Rules.WorkTarget]
  let row: RowModel

  var body: some View {
    ViewThatFits(in: .horizontal) {
      ForEach((0...chips.count).reversed(), id: \.self) { count in
        HStack(spacing: Look.space2) { ForEach(chips.prefix(count), id: \.assessmentId, content: chip) }
      }
    }
    .frame(maxWidth: .infinity, alignment: .trailing)
  }

  private func chip(_ chip: Rules.WorkTarget) -> some View {
    Button {
      row.showRoll(on: chip.assessmentId)
    } label: {
      HStack(spacing: Look.space2) {
        Text(chip.title).lineLimit(1).frame(maxWidth: 160)
        Text(chip.notIn).fontWeight(.bold).foregroundStyle(Look.link).fixedSize()
      }
      .font(.system(size: Look.textBase, weight: .semibold))
      .padding(.horizontal, 14)
      .fixedSize()
      .frame(height: 32)
      .overlay { Capsule().strokeBorder(Look.text3, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3])) }
      .contentShape(.capsule)
    }
    .buttonStyle(.plain)
    .help(chip.title)
    .accessibilityLabel(chip.spoken)
  }
}

/// Return, in green: solid, or outlined where nothing waits to be graded.
struct ReturnButton: View {
  let words: String
  let isSolid: Bool
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      Text(words)
        .font(.system(size: Look.textSm, weight: .semibold))
        .foregroundStyle(isSolid ? Look.onMark : Look.score3Dark)
        .padding(.horizontal, Look.space3)
        .frame(height: 28)
        .background(isSolid ? Look.score3Dark : Look.surface, in: .rect(cornerRadius: Look.radiusSm))
        .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.score3) }
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .fixedSize()
  }
}

/// Blue words that open a page of today's FullVision.
struct WayOut: View {
  let words: String
  let size: CGFloat
  let to: URL

  init(_ words: String, size: CGFloat = Look.textSm, to: URL) { (self.words, self.size, self.to) = (words, size, to) }

  var body: some View {
    Link(destination: to) { UnderlinedWords(words: words) }
      .font(.system(size: size, weight: .semibold))
      .foregroundStyle(Look.link)
      .pointerStyle(.link)
  }
}

// MARK: Files dropped

/// Files held over the Inbox: over one of its places, or anywhere on Roll Call. Only files are taken, never words or a
/// picture from a page.
private struct InboxDrop: DropDelegate {
  let row: RowModel

  func validateDrop(info: DropInfo) -> Bool { info.hasItemsConforming(to: [.fileURL]) }

  func dropEntered(info: DropInfo) { row.isOver = true }

  func dropUpdated(info: DropInfo) -> DropProposal? {
    let place = row.place(at: info.location)
    if row.overPlace != place { row.overPlace = place }
    return DropProposal(operation: place == nil ? .forbidden : .copy)
  }

  func dropExited(info: DropInfo) { end() }

  func performDrop(info: DropInfo) -> Bool {
    let place = row.place(at: info.location)
    end()
    guard let place else { return false }
    let items = info.itemProviders(for: [.fileURL])
    Task {
      var files: [URL] = []
      for item in items { if let file = await Self.file(item) { files.append(file) } }
      if !files.isEmpty { row.add(to: place, files: files) }
    }
    return true
  }

  private func end() { (row.isOver, row.overPlace) = (false, nil) }

  @MainActor private static func file(_ item: NSItemProvider) async -> URL? {
    await withCheckedContinuation { done in
      _ = item.loadObject(ofClass: URL.self) { url, _ in done.resume(returning: url) }
    }
  }
}

/// Files are held over Roll Call: where they would go.
private struct DropCover: View {
  let words: String
  let takes: Bool

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 10)
    VStack(spacing: Look.space2) {
      Text(words).font(.system(size: Look.textBase, weight: .bold))
      if takes { Text(Labels.filesHint).font(.system(size: Look.textSm)).foregroundStyle(Look.text2) }
    }
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Look.active.opacity(0.08), in: shape)
    .background(Look.surface, in: shape)
    .overlay { shape.strokeBorder(Look.active, style: StrokeStyle(lineWidth: 2, dash: [6, 4])) }
    .padding(.top, Look.space3)
    .allowsHitTesting(false)
  }
}
