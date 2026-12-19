import FullVisionKit
import StudentAPI
import SwiftUI

/// One part: play, its name, who recorded it and its length, its waveform, the teacher's comments when it came back for
/// revision, and a menu of what can be done to it.
struct PartRow: View {
  enum Action { case rename, trim, cut, split, up, down, who, again }

  let recording: Recording
  let part: RecPart
  var comments: [RecComment] = []
  let act: (Action) -> Void
  @State private var askingToThrow = false

  var body: some View {
    let playing = recording.player.playing == part.id || recording.player.sounding == part.id
    VStack(alignment: .leading, spacing: 8) {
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
            if recording.isNew(part) {
              Text("New").font(.caption.weight(.bold)).foregroundStyle(.white).padding(.horizontal, 6).padding(
                .vertical, 2
              )
              .background(Color.newDot, in: .rect(cornerRadius: 6))
            }
            Spacer()
            Text(Recording.clock(Recording.keptMs(part))).font(.subheadline.monospacedDigit())
              .foregroundStyle(Color.ink2)
          }
          if recording.isGroup {
            Text(recording.speakers(part).map(recording.fullName).joined(separator: ", ")).font(.subheadline)
              .foregroundStyle(Color.ink2).lineLimit(2)
          }
          Waveform(peaks: part.peaks.map { $0 ?? 0 }, kept: kept).frame(height: 24)
        }
        if recording.canChange { menu }
      }
      ForEach(comments, id: \.id) { comment in
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Text(Recording.clock(Int(comment.at))).font(.subheadline.monospacedDigit()).foregroundStyle(Color.action)
          Text(comment.text ?? "")
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.said, in: .rect(cornerRadius: 12))
      }
      if !comments.isEmpty, recording.canChange, recording.mine(part) {
        BigButton("Record It Again", systemImage: "mic.fill") { act(.again) }
      }
    }
    .padding(.vertical, 10)
    .confirmationDialog("Throw Away \(recording.name(part))?", isPresented: $askingToThrow, titleVisibility: .visible) {
      Button("Throw It Away", role: .destructive) { Task { await recording.remove(part) } }
    } message: {
      Text("It can’t be brought back.")
    }
  }

  /// The kept stretches, 0 to 1 of the whole part.
  private var kept: [ClosedRange<Double>] {
    let ms = Double(max(1, part.ms ?? 1))
    return Recording.spans(part).map {
      min(1, Double($0.0) / ms)...max(min(1, Double($0.0) / ms), min(1, Double($0.1) / ms))
    }
  }

  /// Only the person who recorded a part changes its sound; anyone may move it or say who speaks in it.
  private var menu: some View {
    let mine = recording.mine(part)
    let at = recording.parts.firstIndex { $0.id == part.id } ?? 0
    return Menu {
      if mine {
        Button("Rename", systemImage: "pencil") { act(.rename) }
        Button("Trim", systemImage: "scissors") { act(.trim) }
        Button("Cut Selection", systemImage: "scissors.badge.ellipsis") { act(.cut) }
        Button("Split", systemImage: "square.split.2x1") { act(.split) }
      }
      if recording.parts.count > 1 {
        Button("Move Up", systemImage: "arrow.up") { act(.up) }.disabled(at == 0)
        Button("Move Down", systemImage: "arrow.down") { act(.down) }.disabled(at == recording.parts.count - 1)
      }
      if recording.isGroup { Button("Who’s Speaking?", systemImage: "person.2") { act(.who) } }
      if mine { Button("Throw It Away", systemImage: "trash", role: .destructive) { askingToThrow = true } }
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

/// A part's loudness as bars; what is trimmed or cut off is pale.
struct Waveform: View {
  let peaks: [Double]
  var kept: [ClosedRange<Double>] = [0...1]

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
        context.fill(
          bar, with: .color(kept.contains { $0.contains(place) } ? Color.action : Color.action.opacity(0.2)))
      }
    }
    .accessibilityHidden(true)
  }
}

/// Edit a Part (s/rec-edit-view.ts): Trim keeps from one moment to another; Cut Selection takes a stretch out of the
/// middle; Split cuts it in two at a moment. Whole tenths of a second, and at least half a second each side of a split.
struct PartEditor: View {
  enum Mode { case trim, cut, split }
  let recording: Recording
  let part: RecPart
  let mode: Mode
  @Environment(\.dismiss) private var dismiss
  @State private var from: Double = 0
  @State private var to: Double = 0
  @State private var cut: Double = 0
  @State private var cutFrom: Double = 0
  @State private var cutTo: Double = 0

  var body: some View {
    let ms = Double(max(1, part.ms ?? 1))
    NavigationStack {
      Form {
        Section {
          Waveform(peaks: part.peaks.map { $0 ?? 0 }, kept: shown(ms))
            .frame(height: 48)
            .overlay(alignment: .leading) {
              if mode == .split {
                GeometryReader { box in
                  Rectangle().fill(Color.missing).frame(width: 2).offset(x: box.size.width * cut / ms)
                }
              }
            }
          Text(words).font(.headline.monospacedDigit())
        }
        if mode == .trim {
          Section("Starts At " + Recording.clock(Int(from))) {
            Slider(value: $from, in: 0...ms) { Text("Starts At") }
              .onChange(of: from) { if to - from < 500 { from = max(0, to - 500) } }
          }
          Section("Ends At " + Recording.clock(Int(to))) {
            Slider(value: $to, in: 0...ms) { Text("Ends At") }
              .onChange(of: to) { if to - from < 500 { to = min(ms, from + 500) } }
          }
        } else if mode == .cut {
          Section("Cut From " + Recording.clock(Int(cutFrom))) {
            Slider(value: $cutFrom, in: from...max(from, to)) { Text("Cut From") }
              .onChange(of: cutFrom) { if cutTo < cutFrom { cutTo = cutFrom } }
          }
          Section("Cut To " + Recording.clock(Int(cutTo))) {
            Slider(value: $cutTo, in: from...max(from, to)) { Text("Cut To") }
              .onChange(of: cutTo) { if cutTo < cutFrom { cutFrom = cutTo } }
          }
        } else {
          Section("Split At " + Recording.clock(Int(cut))) {
            Slider(value: $cut, in: from...max(from, to)) { Text("Split At") }
          }
          if !recording.message.isEmpty { Message(text: recording.message) }
        }
      }
      .navigationTitle(title + recording.name(part))
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button(mode == .split ? "Split Here" : mode == .cut ? "Cut" : "Save", action: save)
            .disabled(mode == .cut && cutTo - cutFrom < 100)
        }
      }
      .onAppear {
        let (start, end) = Recording.span(part)
        (from, to, cut) = (Double(start), Double(end), Double(start + end) / 2)
        (cutFrom, cutTo) = (Double(start) + Double(end - start) / 3, Double(start) + Double(end - start) * 2 / 3)
        recording.message = ""
      }
    }
    .presentationDetents([.medium, .large])
  }

  private var title: String { mode == .trim ? "Trim " : mode == .cut ? "Cut From " : "Split " }

  private var words: String {
    switch mode {
    case .trim: "Keeps " + Recording.clock(Int(to - from))
    case .cut: "Takes out " + Recording.clock(Int(cutTo - cutFrom))
    case .split: Recording.clock(Int(cut - from)) + " and " + Recording.clock(Int(to - cut))
    }
  }

  /// What stays: Trim's one stretch, or what is kept now less the stretch being cut.
  private func shown(_ ms: Double) -> [ClosedRange<Double>] {
    guard mode == .cut else { return [(from / ms)...(max(from, to) / ms)] }
    return Recording.spans(part).flatMap { span -> [ClosedRange<Double>] in
      let (start, end) = (Double(span.0), Double(span.1))
      var out: [ClosedRange<Double>] = []
      if cutFrom > start { out.append((start / ms)...(min(end, cutFrom) / ms)) }
      if cutTo < end { out.append((max(start, cutTo) / ms)...(end / ms)) }
      return out
    }
  }

  private func save() {
    let tenth = { (value: Double) in Int((value / 100).rounded()) * 100 }
    if mode == .trim {
      Task { await recording.trim(part, from: tenth(from), to: tenth(to)) }
      return dismiss()
    }
    if mode == .cut {
      Task { await recording.cut(part, from: tenth(cutFrom), to: tenth(cutTo)) }
      return dismiss()
    }
    guard cut - from >= 500, to - cut >= 500 else {
      recording.message = Recording.words(Refusal(code: "bad_split"))
      return
    }
    Task { if await recording.split(part, at: tenth(cut)) { dismiss() } }
  }
}

/// Who's Speaking in This Part? (s/rec-group-who.ts): a group often records around one phone, so anyone in it can tick
/// everyone who talks. Each tick is saved at once; the recorder is always ticked.
struct WhoSheet: View {
  let recording: Recording
  let part: RecPart
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    let now = recording.parts.first { $0.id == part.id } ?? part
    let ticked = recording.speakers(now)
    NavigationStack {
      List(recording.rec?.members ?? [], id: \.id) { member in
        let recorder = member.id == now.by
        Button {
          let next = ticked.contains(member.id) ? ticked.filter { $0 != member.id } : ticked + [member.id]
          Task { await recording.setSpeakers(now, next) }
        } label: {
          HStack {
            Text(recording.fullName(member.id)).foregroundStyle(Color.ink)
            if recorder { Text("Recorded It").font(.subheadline).foregroundStyle(Color.ink2) }
            Spacer()
            Image(systemName: ticked.contains(member.id) ? "checkmark.circle.fill" : "circle")
              .foregroundStyle(ticked.contains(member.id) ? Color.action : Color.quietMark).font(.title3)
          }
        }
        .disabled(recorder)
        .accessibilityAddTraits(ticked.contains(member.id) ? .isSelected : [])
      }
      .navigationTitle("Who’s Speaking?")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
    }
    .presentationDetents([.medium, .large])
  }
}
