import FullVisionKit
import SwiftUI

/// Recording Stopped (s/rec-listen.ts, artboard 7): what a take that did not finish saved, a way to hear it, and
/// three things to do. Nothing is lost by closing it: it shows again the next time Your Recording opens.
struct RecordingStopped: View {
  let recording: Recording
  let saved: KeptTakes.Left
  /// Keep Recording: the saved part is kept and the next one starts.
  let recordNext: () -> Void
  @State private var listening: URL?
  @State private var busy = false
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      VStack(spacing: 16) {
        Spacer()
        Image(systemName: "pause.fill")
          .font(.system(size: 30, weight: .bold))
          .foregroundStyle(Color.orange)
          .frame(width: 72, height: 72)
          .background(Color.orange.opacity(0.15), in: .circle)
          .accessibilityHidden(true)
        Text("Recording Stopped at " + Recording.clock(saved.ms))
          .font(.title2.bold()).multilineTextAlignment(.center).accessibilityAddTraits(.isHeader)
        Text("Saved up to " + Recording.clock(saved.ms) + ".").foregroundStyle(Color.ink2)
        Button(playing ? "Stop" : "Listen to What Was Saved", systemImage: playing ? "stop.fill" : "play.fill") {
          listen()
        }
        .buttonStyle(.bordered)
        if !recording.message.isEmpty {
          Text(recording.message).font(.subheadline).foregroundStyle(Color.missing).multilineTextAlignment(.center)
        }
        Spacer()
        BigButton("Keep Recording", systemImage: "mic.fill", prominent: true, busy: busy) {
          keep { recordNext() }
        }
        BigButton("Save It as It Is", systemImage: "checkmark") { keep {} }
          .disabled(busy)
        Button("Start This Part Over", systemImage: "arrow.counterclockwise", role: .destructive) {
          stopListening()
          recording.dropLeft()
          dismiss()
        }
        .fontWeight(.semibold)
        .frame(maxWidth: .infinity, minHeight: 44)
        .disabled(busy)
      }
      .padding()
      .navigationTitle(recording.title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Not Now") { dismiss() } } }
    }
    .onDisappear { stopListening() }
  }

  private var playing: Bool { recording.player.playing == "saved" }

  private func listen() {
    if playing { return stopListening() }
    guard let file = listening ?? recording.session.takes.whole(saved.take) else { return }
    listening = file
    recording.player.play("saved", file, from: 0, to: saved.ms)
  }

  private func stopListening() {
    recording.player.stop()
    if let listening { try? FileManager.default.removeItem(at: listening) }
    listening = nil
  }

  private func keep(then next: @escaping () -> Void) {
    stopListening()
    busy = true
    Task {
      let kept = await recording.keepLeft()
      busy = false
      if kept {
        dismiss()
        next()
      }
    }
  }
}
