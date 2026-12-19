import StudentAPI
import SwiftUI

/// One part: play, its name and length, its waveform, and a menu to rename, trim or throw it away.
struct PartRow: View {
  let recording: Recording
  let part: RecPart
  let rename: () -> Void
  let trim: () -> Void
  @State private var askingToThrow = false

  var body: some View {
    let playing = recording.player.playing == part.id
    HStack(spacing: 12) {
      Button {
        Task { await recording.play(part) }
      } label: {
        Image(systemName: playing ? "stop.circle.fill" : "play.circle.fill").font(.largeTitle)
      }
      .buttonStyle(.plain)
      .foregroundStyle(Color.action)
      .accessibilityLabel(playing ? "Stop" : "Play " + recording.name(part))
      VStack(alignment: .leading, spacing: 4) {
        HStack {
          Text(recording.name(part)).fontWeight(.semibold).lineLimit(1)
          Spacer()
          Text(Recording.clock(Recording.keptMs(part))).font(.subheadline.monospacedDigit())
            .foregroundStyle(Color.ink2)
        }
        Waveform(peaks: part.peaks.map { $0 ?? 0 }, kept: kept).frame(height: 24)
      }
      if recording.canChange, recording.mine(part) { menu }
    }
    .padding(.vertical, 10)
    .confirmationDialog("Throw Away \(recording.name(part))?", isPresented: $askingToThrow, titleVisibility: .visible) {
      Button("Throw It Away", role: .destructive) { Task { await recording.remove(part) } }
    } message: {
      Text("It can’t be brought back.")
    }
  }

  /// The kept stretch, 0 to 1 of the whole part.
  private var kept: ClosedRange<Double> {
    let (from, to) = Recording.span(part)
    let ms = Double(max(1, part.ms ?? 1))
    return min(1, Double(from) / ms)...max(min(1, Double(from) / ms), min(1, Double(to) / ms))
  }

  private var menu: some View {
    Menu {
      Button("Rename", systemImage: "pencil", action: rename)
      Button("Trim", systemImage: "scissors", action: trim)
      Button("Throw It Away", systemImage: "trash", role: .destructive) { askingToThrow = true }
    } label: {
      Image(systemName: "ellipsis.circle").font(.title2).frame(minWidth: 44, minHeight: 44)
    }
    .accessibilityLabel("Change " + recording.name(part))
  }
}

/// A part still on the phone: uploading, or Did Not Upload with Try Again.
struct UploadRow: View {
  let recording: Recording
  let upload: Recording.Upload

  var body: some View {
    HStack(spacing: 12) {
      if upload.failed {
        Image(systemName: "exclamationmark.icloud.fill").font(.title).foregroundStyle(Color.missing)
      } else {
        ProgressView().frame(width: 36)
      }
      VStack(alignment: .leading, spacing: 2) {
        Text(upload.failed ? "Did Not Upload" : "Uploading").fontWeight(.semibold)
        Text(Recording.clock(upload.take.ms)).font(.subheadline.monospacedDigit()).foregroundStyle(Color.ink2)
      }
      Spacer()
      if upload.failed {
        Button("Try Again") { Task { await recording.tryAgain(upload) } }.buttonStyle(.bordered)
        Button("Throw It Away", systemImage: "trash", role: .destructive) { recording.throwAway(upload) }
          .labelStyle(.iconOnly).buttonStyle(.bordered)
      }
    }
    .padding(.vertical, 10)
    .accessibilityElement(children: .contain)
  }
}

/// A part's loudness as bars; what is trimmed off is pale.
struct Waveform: View {
  let peaks: [Double]
  var kept: ClosedRange<Double> = 0...1

  var body: some View {
    Canvas { context, size in
      guard !peaks.isEmpty else { return }
      let step = size.width / CGFloat(peaks.count)
      for (at, peak) in peaks.enumerated() {
        let height = max(2, size.height * CGFloat(peak / 100))
        let x = CGFloat(at) * step
        let place = Double(at) / Double(peaks.count)
        let bar = Path(
          roundedRect: CGRect(x: x, y: (size.height - height) / 2, width: max(1, step * 0.6), height: height),
          cornerRadius: 1)
        context.fill(bar, with: .color(kept.contains(place) ? Color.action : Color.action.opacity(0.2)))
      }
    }
    .accessibilityHidden(true)
  }
}

/// Trim: keep from one moment to another, in whole tenths of a second, at least half a second.
struct TrimSheet: View {
  let recording: Recording
  let part: RecPart
  @Environment(\.dismiss) private var dismiss
  @State private var from: Double = 0
  @State private var to: Double = 0

  var body: some View {
    let ms = Double(max(1, part.ms ?? 1))
    NavigationStack {
      Form {
        Section {
          Waveform(peaks: part.peaks.map { $0 ?? 0 }, kept: (from / ms)...(max(from, to) / ms)).frame(height: 48)
          Text("Keeps " + Recording.clock(Int(to - from))).font(.headline.monospacedDigit())
        }
        Section("Starts At " + Recording.clock(Int(from))) {
          Slider(value: $from, in: 0...ms) { Text("Starts At") }
            .onChange(of: from) { if to - from < 500 { from = max(0, to - 500) } }
        }
        Section("Ends At " + Recording.clock(Int(to))) {
          Slider(value: $to, in: 0...ms) { Text("Ends At") }
            .onChange(of: to) { if to - from < 500 { to = min(ms, from + 500) } }
        }
      }
      .navigationTitle("Trim " + recording.name(part))
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Save") {
            let (start, end) = (Int((from / 100).rounded()) * 100, Int((to / 100).rounded()) * 100)
            Task { await recording.trim(part, from: start, to: end) }
            dismiss()
          }
        }
      }
      .onAppear {
        let (start, end) = Recording.span(part)
        (from, to) = (Double(start), Double(end))
      }
    }
    .presentationDetents([.medium])
  }
}
