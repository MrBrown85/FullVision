import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// The words of the recording, under its comments, open or closed as the teacher left it
/// (features/grader/web/audio/Transcript.tsx).
struct TranscriptUnder: View {
  let card: Rules.RecordingCard
  let grader: Grader

  private var listening: Listening { grader.work.listening }
  private var maker: TranscriptMaker { .shared }

  var body: some View {
    if let words = listening.words {
      VStack(alignment: .leading, spacing: Look.space3) {
        HStack(spacing: Look.space2) {
          HStack(spacing: Look.space1) {
            Image(systemName: "chevron.right").imageScale(.small).rotationEffect(.degrees(words.isOpen ? 90 : 0))
            Text(Labels.transcript).fontWeight(.semibold)
          }
          .accessibilityHidden(true)
          .overlay {
            FoldButton(name: Labels.transcript, isOpen: words.isOpen) { listening.fold(transcript: !words.isOpen) }
          }
          Text(words.from).foregroundStyle(Look.text2)
          if words.transcript.kind == .own || listening.isMakingHere { Chip(words: Labels.youOnly) }
          Spacer(minLength: 0)
        }
        if words.isOpen {
          if listening.isMakingHere, let making = maker.now {
            progress(making)
          } else {
            tools(words)
            if words.transcript.kind != nil { TranscriptWords(shown: words.transcript, grader: grader) }
          }
          if let said = maker.said, said.cell == grader.shown.workCell, !said.words.isEmpty {
            Text(said.words).foregroundStyle(Look.danger).spoken(said.words)
          }
        }
      }
      .font(.system(size: Look.textBase))
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Labels.transcript)
    }
  }

  /// Which one, the language it is spoken in, and making one here.
  private func tools(_ words: Rules.WordsShown) -> some View {
    Wrapping(across: Look.space3, down: Look.space2) {
      if words.transcript.hasBoth, let kind = words.transcript.kind {
        Picker(
          Labels.whichTranscript,
          selection: Binding {
            kind
          } set: {
            listening.picked = $0
          }
        ) {
          Text(Labels.fromStudents).tag(Rules.TranscriptKind.students)
          Text(Labels.fromHere).tag(Rules.TranscriptKind.own)
        }
        .pickerStyle(.segmented)
        .labelsHidden()
        .fixedSize()
      }
      Picker(
        Labels.spokenIn,
        selection: Binding {
          words.language
        } set: {
          listening.speak($0)
        }
      ) {
        ForEach(words.languages) { Text($0.name).tag($0.id) }
      }
      .labelsHidden()
      .fixedSize()
      .help(Labels.spokenIn)
      Button(words.transcript.make, action: listening.makeTranscript).disabled(maker.now != nil)
      if maker.now != nil { Text(Labels.makingOther).foregroundStyle(Look.text2) }
    }
  }

  private func progress(_ making: TranscriptMaker.Making) -> some View {
    let writing = making.shown?.writing ?? ""
    return VStack(alignment: .leading, spacing: Look.space2) {
      HStack {
        Text(writing.isEmpty ? Labels.gettingReady : writing)
        Spacer(minLength: 0)
        Text(writing.isEmpty ? "" : making.shown?.step ?? "").foregroundStyle(Look.text2)
      }
      ProgressView(value: writing.isEmpty ? making.ready : (making.shown?.percent ?? 0) / 100)
        .accessibilityLabel(Labels.progress)
      Button(Labels.stop, action: maker.stop)
    }
  }
}

/// The lines, by part and speaker, the one being spoken lit and kept in view. A press plays from there.
private struct TranscriptWords: View {
  let shown: Rules.TranscriptShown
  let grader: Grader
  /// The line pressed, or the one words are selected in.
  @State private var picked: Double?
  @State private var lit = -1.0
  @State private var scrolled = Date.distantPast

  /// It stops going along for this long once the teacher scrolls it.
  private static let followsAgain = 3.0
  private var listening: Listening { grader.work.listening }

  var body: some View {
    if shown.parts.isEmpty {
      Text(Labels.noWords)
    } else {
      ScrollViewReader { scroll in
        ScrollView {
          LazyVStack(alignment: .leading, spacing: 2) { ForEach(shown.parts, content: part) }
        }
        .frame(height: 260)
        .onScrollPhaseChange { _, phase in if phase == .interacting { scrolled = .now } }
        .onChange(of: lit) {
          guard Date.now.timeIntervalSince(scrolled) >= Self.followsAgain else { return }
          withAnimation(.easeOut(duration: Look.motionFast)) { scroll.scrollTo(lit) }
        }
      }
      .task(id: Int(listening.at / 200)) {
        let now = try? await grader.rules.lineAt(shown.starts, at: listening.at)
        if let now, now != lit { lit = now }
      }
      if listening.shown?.isFirst == false {
        Button(Labels.commentOnWords, systemImage: "text.bubble") {
          guard let picked, shown.starts.indices.contains(Int(picked)) else { return }
          let at = shown.starts[Int(picked)]
          listening.go(to: at, plays: false)
          listening.ask(at: at, hasRows: !grader.shown.cards.isEmpty)
        }
        .disabled(picked == nil)
      }
    }
  }

  @ViewBuilder private func part(_ part: Rules.TranscriptPart) -> some View {
    Text(part.name)
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(part.colour.isEmpty ? Look.text : Look.colour(part.colour))
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 2)
      .background(part.soft.isEmpty ? Look.controlFill : Look.colour(part.soft), in: .rect(cornerRadius: 6))
      .padding(.top, Look.space2)
      .accessibilityAddTraits(.isHeader)
    ForEach(part.lines, id: \.place, content: line)
  }

  private func line(_ line: Rules.ShownLine) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
      let press = {
        picked = line.place
        listening.go(to: line.at, plays: true)
      }
      HStack(alignment: .top, spacing: Look.space3) {
        Button(line.time, action: press).buttonStyle(.plain).monospacedDigit().foregroundStyle(Look.text2)
          .accessibilityLabel("\(line.time) \(line.text)")
        SpokenWords(words: line.text, press: press) { picked = line.place }
      }
      ForEach(line.moments) { moment in
        Button(moment.time) { listening.go(to: moment.at, plays: true) }
          .controlSize(.mini)
          .accessibilityLabel("\(Labels.comment) at \(moment.time)")
      }
    }
    .padding(.horizontal, Look.space2)
    .padding(.vertical, 3)
    .background(line.place == lit ? Look.activeLight : .clear, in: .rect(cornerRadius: 6))
    .overlay {
      if line.place == picked { RoundedRectangle(cornerRadius: 6).strokeBorder(Look.active, lineWidth: 1.5) }
    }
    .id(line.place)
  }
}
