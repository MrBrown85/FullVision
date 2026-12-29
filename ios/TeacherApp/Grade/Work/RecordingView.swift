import AVFoundation
import FullVisionKit
import SwiftUI
import TeacherKit

/// A recording on the card: its parts, the wave, the times, the controls, and comments on a moment.
struct RecordingView: View {
  /// The comment sheet, on a moment or on a comment made already.
  struct Open: Identifiable {
    let at: Double
    let comment: Rules.PhoneMoment?
    var id: String { comment?.id.rawValue ?? "new \(at)" }
  }

  let page: GradePage
  @Environment(Teacher.self) private var teacher
  @Environment(Grading.self) private var grading
  @State private var recording: Rules.PhoneRecording?
  @State private var player = WholePlayer()
  @State private var files: [URL] = []
  @State private var state = Ready.loading
  @State private var open: Open?
  private enum Ready { case loading, ready, cannot }

  var body: some View {
    Group {
      if let link = recording?.link {
        SentLink(name: link.site, address: link.opens)
      } else if let recording {
        content(recording)
      } else {
        ProgressView().frame(maxWidth: .infinity)
      }
    }
    .task(id: teacher.version) {
      guard let cell = grading.cell(page) else { return }
      recording = (try? await grading.rules.readPhoneRecording(cell)) ?? recording
    }
    .onChange(of: grading.at) { if grading.at != page.id { player.pause() } }
    .onDisappear {
      player.stop()
      for file in files { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
      (files, state) = ([], .loading)
    }
    .sheet(item: $open) { MomentSheet(page: page, open: $0, about: recording?.about ?? [], player: player) }
  }

  private func content(_ recording: Rules.PhoneRecording) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(recording.parts) { part in
        Button {
          play(recording, from: Int(part.at))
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
        Text(recording.total)
      }
      .font(.subheadline.monospacedDigit())
      .foregroundStyle(Color.ink2)
      controls(recording)
      if state == .cannot {
        Message(text: "This recording can’t play on an iPhone. Listen to it in the grader on a computer.")
      }
      BigButton("Comment at \(Self.time(player.at))", systemImage: "text.bubble") {
        player.pause()
        open = .init(at: Double(player.at), comment: nil)
      }
      .disabled(recording.isFull)
      comments(recording)
    }
  }

  private func comments(_ recording: Rules.PhoneRecording) -> some View {
    ForEach(recording.moments) { comment in
      Button {
        open = .init(at: comment.at, comment: comment)
      } label: {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
          Text(comment.time).font(.subheadline.bold().monospacedDigit()).foregroundStyle(Color.action)
          VStack(alignment: .leading, spacing: 2) {
            if let about = recording.about.first(where: { $0.rowId == comment.rowId }) {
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

  private func controls(_ recording: Rules.PhoneRecording) -> some View {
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
          play(recording, from: player.at >= Int(recording.length) ? 0 : player.at)
        }
      }
      control("goforward.10", "Forward 10 Seconds") {
        play(recording, from: min(Int(recording.length), player.at + 10000))
      }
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

  private func isOn(_ part: Rules.PhoneSoundPart, _ recording: Rules.PhoneRecording) -> Bool {
    player.playing && recording.parts.last { Int($0.at) <= player.at } == part
  }

  /// The sound is fetched the first time it is played.
  private func play(_ recording: Rules.PhoneRecording, from ms: Int) {
    Task {
      if state == .loading { await load(recording) }
      if state == .ready { player.play(from: ms) }
    }
  }

  private func load(_ recording: Rules.PhoneRecording) async {
    var links: [Door.SoundPartId: URL] = [:]
    for part in recording.parts {
      guard let data = await sound(part.id), let file = TemporaryFiles.write(data, name: "part." + Self.kind(data)),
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
      named.map { RecordedPart(id: $0.0, from: Int($0.1.from), to: Int($0.1.to)) },
      links: Dictionary(uniqueKeysWithValues: named.compactMap { name, at in links[at.partId].map { (name, $0) } }))
    state = .ready
  }

  /// A part's bytes, which the engine then lets go of.
  private func sound(_ part: Door.SoundPartId) async -> Data? {
    guard let cell = grading.cell(page),
      let address = (try? await teacher.door.openSound(cell, isFirst: false, partId: part)) ?? nil
    else { return nil }
    let data = teacher.door.picture(address)
    try? await teacher.door.letSoundGo(address)
    return data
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
  let recording: Rules.PhoneRecording
  let at: Int
  let seek: (Int) -> Void
  let pick: (Rules.PhoneMoment) -> Void

  var body: some View {
    GeometryReader { box in
      let share = Double(at) / max(1, recording.length)
      ZStack(alignment: .topLeading) {
        Canvas { context, size in
          let step = size.width / Double(max(1, recording.bars.count))
          for (number, peak) in recording.bars.enumerated() {
            let tall = max(3, size.height * 0.7 * peak / 100)
            let bar = CGRect(x: Double(number) * step, y: size.height - tall, width: max(1, step - 2), height: tall)
            let past = Double(number) / Double(recording.bars.count) < share
            context.fill(Path(roundedRect: bar, cornerRadius: 1.5), with: .color(past ? .action : .black.opacity(0.22)))
          }
        }
        .contentShape(.rect)
        .gesture(SpatialTapGesture().onEnded { seek(Int($0.location.x / box.size.width * recording.length)) })
        .accessibilityElement()
        .accessibilityLabel("Where It Is")
        .accessibilityValue(RecordingView.time(at))
        .accessibilityAdjustableAction {
          seek(min(Int(recording.length), max(0, at + ($0 == .increment ? 10000 : -10000))))
        }
        ForEach(recording.moments) { comment in
          Button {
            pick(comment)
          } label: {
            Image(systemName: "text.bubble.fill").foregroundStyle(Color.action).frame(width: 44, height: 28)
              .contentShape(.rect)
          }
          .buttonStyle(.plain)
          .accessibilityHidden(true)
          .position(x: comment.at / max(1, recording.length) * box.size.width, y: 12)
        }
      }
    }
    .frame(height: 76)
  }
}
