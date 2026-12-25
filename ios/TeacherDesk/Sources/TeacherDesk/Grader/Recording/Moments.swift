import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// Back, Play, Forward, the time, and a comment here.
struct Transport: View {
  let card: Rules.RecordingCard
  let shown: Rules.ListeningShown
  let rows: [Rules.GraderCard]
  let listening: Listening
  @State private var clock = ""
  @State private var resumed = ""

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      ViewThatFits(in: .horizontal) {
        HStack(spacing: Look.space3) {
          controls
          Spacer(minLength: 0)
          comment
        }
        VStack(alignment: .leading, spacing: Look.space2) {
          HStack(spacing: Look.space3) { controls }
          comment
        }
      }
      if !shown.isFirst, shown.isFull { MomentLimit(words: Labels.momentsFull) }
    }
    .font(.system(size: Look.textSm))
    // A whole second at a time.
    .task(id: Int(listening.at / 1000)) { clock = await words(listening.at) }
    .task(id: listening.resumed) { if let at = listening.resumed { resumed = await words(at) } }
  }

  @ViewBuilder private var controls: some View {
    round(Labels.back10, "gobackward.10") { listening.jump(-1) }
    round(
      listening.isPlaying ? Labels.pause : Labels.play, listening.isPlaying ? "pause.fill" : "play.fill",
      isMain: true, listening.toggle)
    round(Labels.forward10, "goforward.10") { listening.jump(1) }
    Text("\(clock) / \(card.total)").font(.system(size: Look.textBase).monospacedDigit()).fixedSize()
    if listening.resumed != nil { Text("Resumed at \(resumed)").foregroundStyle(Look.text2).fixedSize() }
    if listening.isLooping {
      Button(Labels.loopOn, systemImage: "repeat", action: listening.endLoop).fixedSize()
    }
  }

  @ViewBuilder private var comment: some View {
    if !shown.isFirst {
      Button("\(Labels.comment) at \(clock)", systemImage: "text.bubble") { listening.ask(hasRows: !rows.isEmpty) }
        .buttonStyle(.tinted)
        .disabled(shown.isFull)
        .fixedSize()
        .popover(isPresented: isAsking, arrowEdge: .bottom) {
          CriterionPick(rows: rows, last: shown.lastRow, at: listening.asking ?? 0, listening: listening)
        }
    }
  }

  private func words(_ at: Double) async -> String { await listening.clock(at) }

  private var isAsking: Binding<Bool> {
    Binding {
      listening.asking != nil
    } set: {
      if !$0 { listening.asking = nil }
    }
  }

  private func round(_ name: String, _ icon: String, isMain: Bool = false, _ press: @escaping () -> Void) -> some View {
    Button(action: press) {
      Image(systemName: icon)
        .font(.system(size: isMain ? 20 : 16, weight: .semibold))
        .foregroundStyle(isMain ? Look.onFill : Look.text)
        .frame(width: isMain ? 44 : 36, height: isMain ? 44 : 36)
        .background(isMain ? Look.activeFill : Look.controlFill, in: .circle)
        .contentShape(.circle)
    }
    .buttonStyle(.bare)
    .help(name)
    .accessibilityLabel(name)
  }
}

/// Which criterion the comment is about: the one of the last tagged comment has the keyboard. ↑ ↓ and Return pick, and
/// Escape makes no comment.
private struct CriterionPick: View {
  let rows: [Rules.GraderCard]
  let last: Door.RowId?
  let at: Double
  let listening: Listening
  @State private var clock = ""
  @State private var lit = 0
  @FocusState private var isIn: Bool

  private var choices: [(row: Door.RowId?, name: String)] {
    rows.map { ($0.rowId, $0.name) } + [(nil, Labels.noCriterion)]
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text("\(Labels.comment) at \(clock) · \(Labels.tagCriterion)")
        .font(.system(size: Look.textSm)).foregroundStyle(Look.text2).padding(.bottom, Look.space1)
      ForEach(Array(choices.enumerated()), id: \.offset) { place, choice in
        Button {
          listening.add(at: at, on: choice.row)
        } label: {
          Text(choice.name)
            .foregroundStyle(place == lit ? Look.onFill : Look.text)
            .padding(.horizontal, Look.space2)
            .padding(.vertical, Look.space1)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(place == lit ? Look.activeFill : .clear, in: .rect(cornerRadius: 6))
            .contentShape(.rect)
        }
        .buttonStyle(.bare)
        .onHover { if $0 { lit = place } }
      }
    }
    .padding(Look.space3)
    .frame(width: 280)
    .focusable()
    .focusEffectDisabled()
    .focused($isIn)
    .onMoveCommand { way in
      if way == .down { lit = min(lit + 1, choices.count - 1) }
      if way == .up { lit = max(lit - 1, 0) }
    }
    .onKeyPress(.return) {
      listening.add(at: at, on: choices[lit].row)
      return .handled
    }
    .onExitCommand { listening.asking = nil }
    .onAppear {
      lit = rows.firstIndex { $0.rowId == last } ?? 0
      isIn = true
    }
    .task { clock = await listening.clock(at) }
  }
}

/// The comments in time order, those made on the first sending under a title of their own.
struct MomentList: View {
  let shown: Rules.ListeningShown
  let grader: Grader
  let writing: FocusState<Door.MomentId?>.Binding

  var body: some View {
    let (before, own) = (shown.moments.filter(\.isEarlier), shown.moments.filter { !$0.isEarlier })
    let title = shown.card == nil ? Labels.atTime : Labels.onRecording
    VStack(alignment: .leading, spacing: Look.space2) {
      if let again = shown.card?.again, !before.isEmpty {
        heading(again.earlier)
        ForEach(before, content: line)
      }
      if !own.isEmpty || before.isEmpty || shown.card == nil {
        heading(title)
        if shown.card == nil { AddAtTime(shown: shown, grader: grader) }
        ForEach(own, content: line)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(title)
  }

  private func heading(_ words: String) -> some View {
    Text(words).font(.system(size: Look.textBase, weight: .semibold)).accessibilityAddTraits(.isHeader)
  }

  private func line(_ moment: Rules.MomentLine) -> some View {
    let name = grader.shown.cards.first { $0.rowId == moment.rowId }?.name ?? ""
    return MomentRow(moment: moment, name: name, shown: shown, grader: grader, writing: writing)
  }
}

private struct MomentRow: View {
  let moment: Rules.MomentLine
  let name: String
  let shown: Rules.ListeningShown
  let grader: Grader
  let writing: FocusState<Door.MomentId?>.Binding

  private var listening: Listening { grader.work.listening }

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
      Button(moment.time) { listening.go(to: moment.at, plays: true) }
        .buttonStyle(PlaysFrom(high: 28))
        .disabled(shown.card == nil)
        .accessibilityLabel("Play from \(moment.time)")
      if !name.isEmpty {
        Chip(words: name, ink: Look.btnTintText, fill: Look.btnTint).frame(maxWidth: 180, alignment: .leading)
          .fixedSize(horizontal: true, vertical: false).help(
            name)
      }
      TextField(
        "Your comment at \(moment.time)",
        text: Binding {
          listening.text(of: moment)
        } set: {
          let words = $0.fitted(in: Int(shown.longest), over: listening.text(of: moment))
          listening.type(grader.fitted(words, from: $0), in: moment.id)
        }, axis: .vertical
      )
      .textFieldStyle(.plain)
      .lineLimit(1...6)
      .focused(writing, equals: moment.id)
      .disabled(shown.isFirst)
      .onExitCommand { writing.wrappedValue = nil }
      .accessibilityLabel("\(Labels.comment) at \(moment.time)")
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 6)
      .background(Look.controlFill, in: .rect(cornerRadius: Look.radiusSm))
      if listening.text(of: moment).utf16.count >= Int(shown.longest) { MomentLimit(words: Labels.momentLong) }
      if !moment.place.isEmpty { Chip(words: moment.place) }
      if !shown.isFirst {
        Button("Delete the comment at \(moment.time)", systemImage: "trash") { listening.remove(moment.id) }
          .labelStyle(.iconOnly)
          .buttonStyle(.quiet)
          .help(Labels.delete)
      }
    }
    .font(.system(size: Look.textBase))
    .onAppear { if listening.newest == moment.id { DispatchQueue.main.async { writing.wrappedValue = moment.id } } }
  }
}

/// A comment on a link: a time, a criterion and the words.
private struct AddAtTime: View {
  let shown: Rules.ListeningShown
  let grader: Grader
  @State private var at = "0:00"
  @State private var row: Door.RowId?
  @State private var text = ""
  @State private var isRefused = false
  @FocusState private var isTyping: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(spacing: Look.space2) {
        Text(Labels.at)
        TextField(Labels.at, text: $at).frame(width: 64).focused($isTyping).onSubmit(add)
        if !grader.shown.cards.isEmpty {
          HousePicker(Labels.criterion, selection: $row) {
            Text(Labels.noCriterion).tag(Door.RowId?.none)
            ForEach(grader.shown.cards, id: \.rowId) { Text($0.name).tag(Optional($0.rowId)) }
          }
          .labelsHidden()
          .frame(maxWidth: 200)
        }
        TextField(Labels.yourComment, text: $text).focused($isTyping).onSubmit(add)
          .onChange(of: text) { was, now in text = now.fitted(in: Int(shown.longest), over: was) }
        Button(Labels.add, action: add).disabled(shown.isFull)
      }
      .textFieldStyle(.house)
      if shown.isFull || text.utf16.count >= Int(shown.longest) {
        MomentLimit(words: shown.isFull ? Labels.momentsFull : Labels.momentLong)
      }
      if isRefused { Text(Labels.timeRefused).foregroundStyle(Look.danger).spoken(Labels.timeRefused) }
    }
    .font(.system(size: Look.textSm))
    .onChange(of: isTyping) { grader.work.isWritingMoment = isTyping }
  }

  private func add() {
    Task {
      guard let time = try? await grader.rules.readTime(at) else { return }
      isRefused = time < 0
      if isRefused { return }
      grader.work.listening.add(at: time, on: row, text)
      text = ""
    }
  }
}

/// Why no more goes in.
private struct MomentLimit: View {
  let words: String

  var body: some View {
    Text(words).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).fixedSize(
      horizontal: false, vertical: true
    )
    .spoken(words)
  }
}

/// On a criterion: the moment of the recording its level was picked at, or of its first comment. A press plays from it.
struct MomentChip: View {
  let listening: Listening
  let rowId: Door.RowId

  var body: some View {
    if listening.shown?.card != nil, let time = listening.shown?.rowTimes.first(where: { $0.rowId == rowId }) {
      Button(time.time, systemImage: "play.fill") { listening.go(to: time.at, plays: true) }
        .buttonStyle(PlaysFrom(high: 24))
        .accessibilityLabel("Play the recording at \(time.time)")
    }
  }
}

/// A moment to play from, white on blue (features/grader/web/audio/MomentChip.module.css).
private struct PlaysFrom: ButtonStyle {
  let high: CGFloat

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.system(size: Look.textXs, weight: .bold).monospacedDigit())
      .foregroundStyle(Look.onFill)
      .padding(.horizontal, Look.space2)
      .frame(height: high)
      .background(Look.activeFill, in: .rect(cornerRadius: Look.radiusXs))
      .contentShape(.rect)
      .opacity(configuration.isPressed ? 0.7 : 1)
  }
}
