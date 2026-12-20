import AVFoundation
import FullVisionKit
import SwiftUI

/// A recording on the card: its parts, the wave, the times, the controls, and comments on a moment.
struct RecordingView: View {
  struct Recording: Decodable, Equatable, Sendable {
    struct Stretch: Decodable, Equatable, Sendable { let part: String, from: Int, to: Int }
    struct Part: Decodable, Equatable, Identifiable, Sendable { let id: String, title: String, line: String, at: Int }
    struct About: Decodable, Equatable, Sendable { let id: String, name: String }
    struct Comment: Decodable, Equatable, Identifiable, Sendable {
      let id: String
      let at: Int
      let crit: String?
      let text: String
      let time: String
      let label: String
    }
    let total: Int
    let length: String
    let stretches: [Stretch]
    let parts: [Part]
    let peaks: [Double]
    let about: [About]
    let comments: [Comment]
  }
  /// The comment sheet, on a moment or on a comment made already.
  struct Open: Identifiable {
    let at: Int
    let comment: Recording.Comment?
    var id: Int { at }
  }

  let page: GradePage
  @Environment(Teacher.self) private var teacher
  @Environment(Grading.self) private var grading
  @State private var recording: Recording?
  @State private var player = WholePlayer()
  @State private var files: [URL] = []
  @State private var state = Ready.loading
  @State private var open: Open?
  private enum Ready { case loading, ready, cannot }

  var body: some View {
    Group {
      if let recording { content(recording) } else { ProgressView().frame(maxWidth: .infinity) }
    }
    .task(id: teacher.version) { recording = await teacher.grade("recording", page.aid, page.sid) ?? recording }
    .onChange(of: grading.at) { if grading.at != page.id { player.pause() } }
    .onDisappear {
      player.stop()
      for file in files { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
      (files, state) = ([], .loading)
    }
    .sheet(item: $open) { MomentSheet(page: page, open: $0, about: recording?.about ?? [], player: player) }
  }

  private func content(_ recording: Recording) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(recording.parts) { part in
        Button {
          play(recording, from: part.at)
        } label: {
          HStack {
            VStack(alignment: .leading, spacing: 2) {
              Text(part.title).fontWeight(.semibold).foregroundStyle(Color.ink)
              Text(part.line).font(.subheadline).foregroundStyle(Color.ink2)
            }
            .multilineTextAlignment(.leading)
            Spacer()
            Image(systemName: "play.fill").foregroundStyle(Color.action)
          }
          .padding(12)
          .background(isOn(part, recording) ? Color.said : Color.page, in: .rect(cornerRadius: 10))
        }
        .buttonStyle(.plain)
        .accessibilityHint("Plays from here")
      }
      Wave(
        recording: recording, at: player.at, seek: { play(recording, from: $0) },
        pick: { open = .init(at: $0.at, comment: $0) })
      HStack {
        Text(Self.time(player.at)).accessibilityLabel("At \(Self.time(player.at))")
        Spacer()
        Text(recording.length)
      }
      .font(.subheadline.monospacedDigit())
      .foregroundStyle(Color.ink2)
      controls(recording)
      if state == .cannot {
        Message(text: "This recording can’t play on an iPhone. Listen to it in the grader on a computer.")
      }
      BigButton("Comment at \(Self.time(player.at))", systemImage: "text.bubble") {
        player.pause()
        open = .init(at: player.at, comment: nil)
      }
      comments(recording)
    }
  }

  private func comments(_ recording: Recording) -> some View {
    ForEach(recording.comments) { comment in
      Button {
        open = .init(at: comment.at, comment: comment)
      } label: {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
          Text(comment.time).font(.subheadline.bold().monospacedDigit()).foregroundStyle(Color.action)
          VStack(alignment: .leading, spacing: 2) {
            if let about = recording.about.first(where: { $0.id == comment.crit }) {
              Text(about.name).font(.subheadline).foregroundStyle(Color.ink2)
            }
            Text(comment.text).foregroundStyle(Color.ink)
          }
          .multilineTextAlignment(.leading)
          Spacer(minLength: 0)
        }
        .frame(minHeight: 44)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityHint("Edits the comment")
    }
  }

  private func controls(_ recording: Recording) -> some View {
    HStack {
      Menu {
        ForEach([1, 1.5, 2], id: \.self) { (speed: Float) in
          Button(Self.speed(speed), systemImage: player.rate == speed ? "checkmark" : "") { player.rate = speed }
        }
      } label: {
        Text(Self.speed(player.rate)).font(.headline).frame(minWidth: 44, minHeight: 44)
      }
      .accessibilityLabel("Playback Speed, \(Self.speed(player.rate))")
      Spacer()
      control("gobackward.10", "Back 10 Seconds") { play(recording, from: max(0, player.at - 10000)) }
      control(player.playing ? "pause.fill" : "play.fill", player.playing ? "Pause" : "Play", big: true) {
        if player.playing {
          player.pause()
        } else {
          play(recording, from: player.at >= recording.total ? 0 : player.at)
        }
      }
      control("goforward.10", "Forward 10 Seconds") { play(recording, from: min(recording.total, player.at + 10000)) }
      Spacer()
      Color.clear.frame(width: 44, height: 44)
    }
    .foregroundStyle(Color.ink)
  }

  private func control(_ icon: String, _ name: String, big: Bool = false, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      Image(systemName: icon).font(big ? .largeTitle : .title2).frame(width: 56, height: 56).contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(name)
  }

  private func isOn(_ part: Recording.Part, _ recording: Recording) -> Bool {
    player.playing && recording.parts.last { $0.at <= player.at } == part
  }

  /// The sound is fetched the first time it is played.
  private func play(_ recording: Recording, from ms: Int) {
    Task {
      if state == .loading { await load(recording) }
      if state == .ready { player.play(from: ms) }
    }
  }

  private func load(_ recording: Recording) async {
    var links: [String: URL] = [:]
    for part in recording.parts {
      guard let address: String = await teacher.grade("recordedPart", page.aid, page.sid, part.id),
        let data = await teacher.bytes(address), let file = TemporaryFiles.write(data, name: "part." + Self.kind(data)),
        (try? await AVURLAsset(url: file).load(.isPlayable)) == true
      else {
        state = .cannot
        return
      }
      files.append(file)
      links[part.id] = file
    }
    // A part can keep more than one stretch, so each stretch has a name of its own.
    let named = recording.stretches.enumerated().map { ("\($0.offset)", $0.element) }
    player.load(
      named.map { RecordedPart(id: $0.0, from: $0.1.from, to: $0.1.to) },
      links: Dictionary(uniqueKeysWithValues: named.compactMap { name, at in links[at.part].map { (name, $0) } }))
    state = .ready
  }

  private static func kind(_ data: Data) -> String {
    data.starts(with: Data("RIFF".utf8)) ? "wav" : data.dropFirst(4).starts(with: Data("ftyp".utf8)) ? "m4a" : "webm"
  }
  static func time(_ ms: Int) -> String {
    Duration.milliseconds(ms).formatted(
      .time(pattern: .minuteSecond(padMinuteToLength: 1, roundFractionalSeconds: .down)))
  }
  private static func speed(_ rate: Float) -> String { rate.formatted() + "×" }
}

/// The sound drawn as bars, dark up to now, with a pin on each comment. A tap or a drag goes there.
private struct Wave: View {
  let recording: RecordingView.Recording
  let at: Int
  let seek: (Int) -> Void
  let pick: (RecordingView.Recording.Comment) -> Void

  var body: some View {
    GeometryReader { box in
      let share = Double(at) / Double(max(1, recording.total))
      ZStack(alignment: .topLeading) {
        Canvas { context, size in
          let step = size.width / Double(max(1, recording.peaks.count))
          for (number, peak) in recording.peaks.enumerated() {
            let tall = max(3, size.height * 0.7 * peak / 100)
            let bar = CGRect(x: Double(number) * step, y: size.height - tall, width: max(1, step - 2), height: tall)
            let past = Double(number) / Double(recording.peaks.count) < share
            context.fill(Path(roundedRect: bar, cornerRadius: 1.5), with: .color(past ? .action : .black.opacity(0.22)))
          }
        }
        .contentShape(.rect)
        .gesture(SpatialTapGesture().onEnded { seek(Int($0.location.x / box.size.width * Double(recording.total))) })
        .accessibilityElement()
        .accessibilityLabel("Where It Is")
        .accessibilityValue(RecordingView.time(at))
        .accessibilityAdjustableAction { seek(min(recording.total, max(0, at + ($0 == .increment ? 10000 : -10000)))) }
        ForEach(recording.comments) { comment in
          Button {
            pick(comment)
          } label: {
            Image(systemName: "text.bubble.fill").foregroundStyle(Color.action).frame(width: 44, height: 28)
              .contentShape(.rect)
          }
          .buttonStyle(.plain)
          .accessibilityHidden(true)
          .position(x: Double(comment.at) / Double(max(1, recording.total)) * box.size.width, y: 12)
        }
      }
    }
    .frame(height: 76)
  }
}
