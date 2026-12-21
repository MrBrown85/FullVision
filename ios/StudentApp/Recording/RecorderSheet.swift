import FullVisionKit
import StudentAPI
import SwiftUI
import UIKit

/// Recording a part, as Voice Memos does: the clock, the level, Pause and Done. It opens on Get Ready
/// (docs/decisions/2026-12-04-record-get-ready.md): the microphone is open and says whether it hears the student, and
/// Start Recording counts 3, 2, 1 before anything is kept. Done keeps the part and it starts uploading; Throw It Away
/// drops it. The sheet can't be swiped away while a part is being made.
struct RecorderSheet: View {
  let recording: Recording
  /// Record It Again: the part the new take replaces.
  let replacing: RecPart?
  @State private var recorder = Recorder()
  @State private var askingToThrow = false
  @State private var script: String?
  @AppStorage("showingScript") private var showingScript = false
  @State private var writingScript: Writing?
  @State private var countdown: Int?
  /// The 3, 2, 1: Cancel stops it, so the microphone never starts behind a closed sheet.
  @State private var counting: Task<Void, Never>?
  @Environment(\.dismiss) private var dismiss
  @Environment(\.openURL) private var openURL

  var body: some View {
    NavigationStack {
      VStack(spacing: showingScript ? 12 : 24) {
        if showingScript {
          if let script {
            Teleprompter(words: script, running: recorder.state == .recording)
              .overlay { if let countdown, showingScript { Counting(number: countdown) } }
          } else {
            NoScript { writingScript = recording.scriptDraft() }
          }
          HStack(spacing: 16) {
            Text(Recording.clock(Int(recorder.seconds * 1000)))
              .font(.system(size: 28, weight: .light).monospacedDigit())
              .accessibilityLabel("Recorded " + Recording.clock(Int(recorder.seconds * 1000)))
            Meter(level: recorder.level, on: recorder.state == .recording || recorder.ready).frame(height: 24)
          }
          if recorder.state == .idle { ReadyLine(recorder: recorder, counting: countdown) }
        } else {
          Spacer()
          Text(Recording.clock(Int(recorder.seconds * 1000)))
            .font(.system(size: 64, weight: .light).monospacedDigit())
            .accessibilityLabel("Recorded " + Recording.clock(Int(recorder.seconds * 1000)))
          Meter(level: recorder.level, on: recorder.state == .recording || recorder.ready).frame(height: 48)
          if recorder.state == .idle {
            ReadyLine(recorder: recorder, counting: countdown)
          } else {
            Text(said).font(.headline).foregroundStyle(Color.ink2)
          }
          Spacer()
        }
        if recorder.denied {
          denied
        } else if recorder.failed {
          Message(text: "The microphone didn’t start. Try again.")
        }
        controls
      }
      .padding(24)
      .navigationTitle(
        replacing.map { "Again: " + recording.name($0) }
          ?? "Part \(recording.parts.count + recording.uploads.count + 1)"
      )
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          if recorder.state == .idle { Button("Cancel") { dismiss() } }
        }
        ToolbarItemGroup(placement: .primaryAction) {
          if showingScript, script != nil, recorder.state == .idle {
            Button("Edit My Script", systemImage: "square.and.pencil") { writingScript = recording.scriptDraft() }
          }
          Toggle("Show My Script", systemImage: "text.alignleft", isOn: $showingScript.animation())
        }
      }
      .confirmationDialog("Throw Away This Part?", isPresented: $askingToThrow, titleVisibility: .visible) {
        Button("Throw It Away", role: .destructive) {
          recorder.discard()
          dismiss()
        }
        Button("Keep Recording", role: .cancel) {}
      }
    }
    .interactiveDismissDisabled(recorder.state != .idle)
    .onChange(of: writingScript == nil) { if writingScript == nil { Task { script = await recording.script() } } }
    .sheet(item: $writingScript) { draft in
      NavigationStack {
        WritingView(draft: draft)
          .task { await draft.open() }
          .toolbar {
            ToolbarItem(placement: .confirmationAction) { Button("Done") { writingScript = nil }.fontWeight(.semibold) }
          }
      }
    }
    .task { script = await recording.script() }
    .task { await recorder.open() }
    .onDisappear {
      counting?.cancel()
      if recorder.state != .idle { keep() } else { recorder.close() }
    }
  }

  private var said: String {
    switch recorder.state {
    case .idle: ""
    case .recording: "Recording"
    case .paused: "Paused"
    }
  }

  @ViewBuilder private var controls: some View {
    switch recorder.state {
    case .idle:
      BigButton(
        countdown.map { "Starting in \($0)" } ?? "Start Recording", systemImage: "record.circle", prominent: true
      ) {
        let before = Double(recording.totalMs - (replacing.map(Recording.keptMs) ?? 0)) / 1000
        let aim = Double(recording.rec?.target_ms ?? 0) / 1000
        recorder.about = (RecordingAttributes(title: recording.title, aim: aim), before)
        counting = Task {
          // 3, 2, 1 first, every time, so the start is never sudden; nothing before it is kept.
          for number in [3, 2, 1] {
            countdown = number
            guard (try? await Task.sleep(for: .seconds(1))) != nil else { return countdown = nil }
          }
          countdown = nil
          await recorder.start(recording.piece, takes: recording.session.takes)
        }
      }
      .tint(Color.missing)
      .disabled(countdown != nil)
    case .recording, .paused:
      HStack(spacing: 12) {
        Button("Throw It Away", systemImage: "trash", role: .destructive) { askingToThrow = true }
          .labelStyle(.iconOnly).buttonStyle(.bordered).controlSize(.large).tint(Color.missing)
        BigButton(
          recorder.state == .paused ? "Resume" : "Pause",
          systemImage: recorder.state == .paused ? "record.circle" : "pause.fill"
        ) { recorder.state == .paused ? recorder.resume() : recorder.pause() }
        BigButton("Done", systemImage: "checkmark", prominent: true, action: keep)
      }
    }
  }

  private var denied: some View {
    VStack(spacing: 12) {
      Text("FullVision can’t use the microphone. Turn it on in Settings, then come back.")
        .multilineTextAlignment(.center)
      Button("Open Settings") { if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) } }
        .buttonStyle(.bordered)
    }
  }

  /// Done: the part goes up while the student carries on.
  private func keep() {
    let (recorder, recording, replacing) = (recorder, recording, replacing)
    Task { if let take = await recorder.stop() { await recording.add(take, replacing: replacing?.id) } }
    dismiss()
  }
}

/// Get Ready's words under the level: whether the microphone hears the student (s/rec-ready.ts).
private struct ReadyLine: View {
  let recorder: Recorder
  let counting: Int?

  var body: some View {
    Group {
      if counting != nil {
        Text("Get Ready…").foregroundStyle(Color.ink2)
      } else if recorder.heard {
        Label("We Can Hear You", systemImage: "checkmark.circle.fill").foregroundStyle(Color.handedIn)
      } else if recorder.quiet {
        Label("We Can’t Hear You", systemImage: "mic.slash.fill").foregroundStyle(Color.orange)
      } else if recorder.ready {
        Text("Say Something to Test Your Microphone").foregroundStyle(Color.ink2)
      }
    }
    .font(.headline)
    .multilineTextAlignment(.center)
    .accessibilityAddTraits(.updatesFrequently)
  }
}

/// How loud it is now: a row of bars that rise with the voice.
private struct Meter: View {
  let level: Double, on: Bool

  var body: some View {
    HStack(spacing: 4) {
      ForEach(0..<24, id: \.self) { at in
        let lit = on && Double(at) / 24 < level
        RoundedRectangle(cornerRadius: 2)
          .fill(lit ? Color.missing : Color.hairline)
          .frame(width: 6, height: 12 + CGFloat(at % 6) * 6)
      }
    }
    .animation(.linear(duration: 0.1), value: level)
    .accessibilityHidden(true)
  }
}

/// Paste a Link (s/rec-link.ts): https only, with the web page's warning that a shared file may open only for its owner.
struct LinkSheet: View {
  let recording: Recording
  @State private var text = ""
  @State private var sending = false
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      Form {
        Section {
          TextField("https://", text: $text, axis: .vertical)
            .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
            .onChange(of: text) { recording.message = "" }
          PasteButton(payloadType: String.self) { if let got = $0.first { text = got } }
        } header: {
          Text("Your Link")
        } footer: {
          if !recording.message.isEmpty { Message(text: recording.message) }
        }
        Section {
          Label {
            VStack(alignment: .leading, spacing: 4) {
              Text("Can Your Teacher Open It?").fontWeight(.semibold)
              Text(
                "OneDrive, Google Drive and private YouTube links often open only for you. In Share, choose Anyone With the Link."
              )
            }
          } icon: {
            Image(systemName: "person.2.badge.key").foregroundStyle(Color.action)
          }
        }
      }
      .navigationTitle("Paste a Link")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Send Link") {
            sending = true
            Task {
              if await recording.sendLink(text) { dismiss() }
              sending = false
            }
          }
          .disabled(sending || text.trimmingCharacters(in: .whitespaces).isEmpty)
        }
      }
    }
  }
}
