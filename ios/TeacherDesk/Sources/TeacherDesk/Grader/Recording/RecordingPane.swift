import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// The recording a student or a group sent, in place of pages: played here, with the comments made at its moments
/// (features/grader/web/audio/RecordingPane.tsx).
struct RecordingPane: View {
  let grader: Grader
  let covered: Double
  @FocusState private var writing: Door.MomentId?
  @State private var barHeight = 40.0

  private var listening: Listening { grader.work.listening }
  /// The rubric's criteria, for a comment to be about.
  private var rows: [Rules.GraderCard] { grader.shown.cards }

  var body: some View {
    ScrollView {
      VStack(spacing: Look.space3) {
        if let shown = listening.shown {
          if let again = shown.card?.again { SentAgainBar(again: again, shown: shown, grader: grader) }
          VStack(alignment: .leading, spacing: Look.space3) {
            if let card = shown.card {
              played(card, shown)
            } else if let link = shown.link {
              LinkSent(link: link, grader: grader)
            }
            MomentList(shown: shown, grader: grader, writing: $writing)
            if let card = shown.card { TranscriptUnder(card: card, grader: grader) }
          }
          .padding(Look.space5)
          .frame(maxWidth: .infinity, alignment: .leading)
          .modifier(Paper())
          if let card = shown.card, let list = card.list { WhoSpoke(card: card, list: list, listening: listening) }
        }
        if let note = grader.shown.work?.note {
          VStack(alignment: .leading, spacing: Look.space1) {
            Text(note.title).font(.system(size: Look.textSm, weight: .semibold)).accessibilityAddTraits(.isHeader)
            Text(note.text).font(.system(size: Look.textBase)).textSelection(.enabled)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(Look.space4)
          .modifier(Paper())
        }
      }
      .frame(maxWidth: 880)
      .padding(Look.space6)
      .padding(.top, listening.shown?.card == nil ? 0 : barHeight)
      .frame(maxWidth: .infinity)
    }
    .padding(.trailing, covered)
    .overlay(alignment: .top) {
      if let ways = listening.ways, listening.shown?.card != nil {
        ListeningBar(ways: ways, listening: listening)
          .onGeometryChange(for: Double.self) {
            $0.size.height
          } action: {
            barHeight = $0
          }
          .padding(.trailing, covered).padding(.top, Look.space3)
      }
    }
    .background(alignment: .topLeading) {
      if let sound = listening.sound { SoundInWindow(sound: sound).frame(width: 1, height: 1) }
    }
    .foregroundStyle(Look.text)
    .background(Look.bgSecondary)
    .onChange(of: writing) { was, now in
      grader.work.isWritingMoment = now != nil
      if let was { listening.left(was) }
    }
    .onDisappear { grader.work.isWritingMoment = false }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.studentWork)
    .sheet(isPresented: Bindable(listening).showsKeys) { ListeningKeys(rules: grader.rules) }
  }

  @ViewBuilder private func played(_ card: Rules.RecordingCard, _ shown: Rules.ListeningShown) -> some View {
    if let added = shown.added {
      HStack(spacing: Look.space3) {
        Text(added.words)
        Button(added.play, action: listening.playAdded)
      }
      .padding(Look.space3)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Look.focusBannerBg, in: .rect(cornerRadius: Look.radiusSm))
      .spoken(added.words)
    }
    if let list = card.list {
      SoundPartTitle(list: list, listening: listening)
    } else {
      PartStrip(card: card, listening: listening)
    }
    SoundWave(card: card, shown: shown, rows: rows, listening: listening)
    Transport(card: card, shown: shown, rows: rows, listening: listening)
    if !listening.failed.isEmpty {
      Text(listening.failed).font(.system(size: Look.textBase)).foregroundStyle(Look.danger).spoken(listening.failed)
    }
  }
}

/// How fast, Skip Silence and Voice Boost, kept for the next one, and its keys.
private struct ListeningBar: View {
  let ways: Rules.ListeningBar
  let listening: Listening

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space3) {
        speed
        switches
        keys
      }
      .fixedSize()
      VStack(spacing: Look.space2) {
        HStack(spacing: Look.space3) {
          speed
          keys
        }
        HStack(spacing: Look.space3) { switches }
      }
      .fixedSize()
    }
    .toggleStyle(.switch)
    .controlSize(.small)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .background(.regularMaterial, in: .rect(cornerRadius: Look.radius))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.dividerStrong) }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.workTools)
  }

  private var speed: some View {
    Picker(
      Labels.speed,
      selection: Binding {
        ways.speed
      } set: { speed in
        listening.listen { $0.speed = speed }
      }
    ) {
      ForEach(ways.speeds, id: \.speed) { Text($0.name).tag($0.speed) }
    }
    .pickerStyle(.segmented)
    .labelsHidden()
  }

  @ViewBuilder private var switches: some View {
    Toggle(
      Labels.skipSilence,
      isOn: Binding {
        ways.skipsSilence
      } set: { isOn in
        listening.listen { $0.skipsSilence = isOn }
      })
    Toggle(
      Labels.voiceBoost,
      isOn: Binding {
        ways.hasBoost
      } set: { isOn in
        listening.listen { $0.hasBoost = isOn }
      })
  }

  private var keys: some View {
    Button(Labels.keys, systemImage: "keyboard") { listening.showsKeys = true }
      .labelStyle(.iconOnly).help(Labels.keys)
  }
}

/// Behind ?.
private struct ListeningKeys: View {
  let rules: Rules
  @State private var lines: [Rules.KeyLine] = []
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(Labels.keys).font(.system(size: Look.textXl, weight: .semibold)).accessibilityAddTraits(.isHeader)
      Grid(alignment: .leading, horizontalSpacing: Look.space5, verticalSpacing: Look.space2) {
        ForEach(lines, id: \.does) { line in
          GridRow {
            HStack(spacing: Look.space1) { ForEach(line.keys, id: \.self) { Chip(words: $0) } }
            Text(line.does)
          }
        }
      }
      .font(.system(size: Look.textBase))
      Button(Labels.done) { dismiss() }.keyboardShortcut(.defaultAction).frame(
        maxWidth: .infinity, alignment: .trailing)
    }
    .padding(Look.space5)
    .frame(minWidth: 360)
    .task { lines = (try? await rules.readKeyList()) ?? [] }
    .onExitCommand { dismiss() }
  }
}

/// First Time and Sent Again, and playing only what changed.
private struct SentAgainBar: View {
  let again: Rules.SentAgain
  let shown: Rules.ListeningShown
  let grader: Grader

  var body: some View {
    HStack(spacing: Look.space3) {
      Picker(
        Labels.whichTime,
        selection: Binding {
          shown.isFirst
        } set: {
          grader.showWork(isFirst: $0)
        }
      ) {
        ForEach(again.versions, id: \.isFirst) { Text($0.name).tag($0.isFirst) }
      }
      .pickerStyle(.segmented)
      .labelsHidden()
      .fixedSize()
      if !shown.isFirst, let from = again.from {
        Button(again.changed, systemImage: "play.fill") { grader.work.listening.play(from) }
      }
      Spacer(minLength: 0)
    }
  }
}

/// A link sent in place of a recording: it opens in the browser, and comments go at a time typed in.
private struct LinkSent: View {
  let link: Rules.LinkCard
  let grader: Grader

  var body: some View {
    HStack(spacing: Look.space3) {
      Image(systemName: "link").font(.system(size: 28)).foregroundStyle(Look.text2).accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(link.site).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Text(link.line).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).lineLimit(1).help(link.line)
      }
      Spacer(minLength: 0)
      if let address = URL(string: link.opens), !link.opens.isEmpty {
        Link(Labels.openTab, destination: address).buttonStyle(.bordered)
      }
    }
    if grader.shown.mayRevise {
      HStack(spacing: Look.space3) {
        VStack(alignment: .leading, spacing: 2) {
          Text(Labels.wantFile).fontWeight(.semibold)
          Text(Labels.wantFileWhy).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
        }
        .font(.system(size: Look.textSm))
        Spacer(minLength: 0)
        Button(Labels.askFile) { grader.revise(asking: Labels.askFileFix) }
      }
    }
  }
}
