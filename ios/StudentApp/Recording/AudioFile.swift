import AVFoundation
import CoreTransferable
import Foundation
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// Choose a File on Your Recording (s/rec-file.ts): a song, a voice memo or a video becomes one part. Apple's own
/// exporter keeps only the sound, as AAC in an MP4 file like a part the microphone made, so a video's picture never
/// leaves the phone. What cannot be used says why, in the web page's words (s/rec-file-kind.ts).
enum AudioFile {
  struct Refused: Error, Equatable { let words: String }

  /// The server's limits on one part (supabase/functions/_shared/audio-check.ts).
  static let most = 100 * 1024 * 1024
  static let longest = 3 * 60 * 60 * 1000

  static func take(from source: URL, into folder: URL = Recorder.folder) async throws(Refused) -> Take {
    let open = source.startAccessingSecurityScopedResource()
    defer { if open { source.stopAccessingSecurityScopedResource() } }
    if source.pathExtension.lowercased() == "band" {
      throw Refused(
        words:
          "A GarageBand project is not a sound yet. In GarageBand, open your song, tap Share and then Song, save it to Files, and choose that file."
      )
    }
    let asset = AVURLAsset(url: source)
    let video = ((try? await asset.loadTracks(withMediaType: .video)) ?? []).isEmpty == false
    guard let sound = try? await asset.loadTracks(withMediaType: .audio), !sound.isEmpty else {
      throw Refused(
        words: video
          ? "We could not read the sound in that video. Export just the sound as an MP3 or M4A, then choose that file."
          : "That is not an audio file. Choose a file that holds sound: MP3, M4A, WAV, AAC or a video.")
    }
    let seconds = (try? await asset.load(.duration).seconds) ?? 0
    let ms = seconds.isFinite ? Int((seconds * 1000).rounded()) : 0
    guard ms >= 500 else { throw Refused(words: "That file is empty. Choose a file that has sound in it.") }
    guard ms <= longest else {
      throw Refused(words: "That recording is too long. One part can be up to 3 hours. Send it in shorter parts.")
    }
    let out = folder.appending(path: UUID().uuidString + ".m4a")
    guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetAppleM4A) else {
      throw unreadable
    }
    do { try await session.export(to: out, as: .m4a) } catch { throw unreadable }
    let bytes = (try? out.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
    guard bytes > 0 else { throw unreadable }
    guard bytes <= most else {
      try? FileManager.default.removeItem(at: out)
      throw Refused(words: "This one is too big to send from a phone. Send it from a computer, or send a shorter part.")
    }
    return Take(file: out, ms: ms, peaks: peaks(out), bytes: bytes)
  }

  private static var unreadable: Refused {
    Refused(words: "This phone could not open that file. Export it as an MP3 or M4A, then choose it again.")
  }

  /// The loudest moment in each slice of the sound, read through Apple's own decoder a second at a time.
  static func peaks(_ file: URL) -> [Double] {
    guard let audio = try? AVAudioFile(forReading: file), audio.length > 0 else { return [] }
    let frames = AVAudioFrameCount(max(1, audio.length / AVAudioFramePosition(Recorder.peakCount)))
    guard let buffer = AVAudioPCMBuffer(pcmFormat: audio.processingFormat, frameCapacity: frames) else { return [] }
    var levels: [Double] = []
    while (try? audio.read(into: buffer, frameCount: frames)) != nil, buffer.frameLength > 0 {
      guard let channel = buffer.floatChannelData?[0] else { break }
      var loudest: Float = 0
      for at in 0..<Int(buffer.frameLength) { loudest = max(loudest, abs(channel[at])) }
      levels.append(Double(min(1, loudest)))
    }
    return Recorder.peaks(levels)
  }
}

extension Recording {
  /// A chosen file or video, as one more part. The phone works while it reads; what it cannot use says why.
  func add(file: URL) async {
    message = ""
    do throws(AudioFile.Refused) {
      await add(try await AudioFile.take(from: file))
    } catch {
      message = error.words
    }
  }
}

/// A video from the photo library, copied where Apple's exporter can read it.
struct Movie: Transferable {
  let file: URL

  static var transferRepresentation: some TransferRepresentation {
    FileRepresentation(importedContentType: .movie) { received in
      let copy = URL.temporaryDirectory.appending(path: UUID().uuidString + "." + received.file.pathExtension)
      try FileManager.default.copyItem(at: received.file, to: copy)
      return Movie(file: copy)
    }
  }
}

/// Choose a File on Your Recording: from Files, or a video from the photo library. It spins while the phone reads it.
struct ChooseSoundFile: View {
  let recording: Recording
  @State private var choosingFile = false
  @State private var choosingVideo = false
  @State private var video: PhotosPickerItem?
  @State private var reading = false

  var body: some View {
    Menu {
      Button("Choose From Files", systemImage: "folder") { choosingFile = true }
      Button("Choose a Video", systemImage: "video") { choosingVideo = true }
    } label: {
      Group {
        if reading {
          ProgressView().accessibilityLabel("Reading the file")
        } else {
          Label("Choose a File", systemImage: "waveform.badge.plus")
        }
      }
      .fontWeight(.semibold)
      .frame(maxWidth: .infinity, minHeight: 28)
    }
    .buttonStyle(.bordered)
    .controlSize(.large)
    .disabled(reading)
    .fileImporter(isPresented: $choosingFile, allowedContentTypes: [.audio, .movie, .audiovisualContent]) { chosen in
      if case .success(let file) = chosen { read { await recording.add(file: file) } }
    }
    .photosPicker(isPresented: $choosingVideo, selection: $video, matching: .videos, preferredItemEncoding: .current)
    .onChange(of: video) {
      guard let item = video else { return }
      video = nil
      read {
        guard let movie = try? await item.loadTransferable(type: Movie.self) else {
          recording.message = "This phone could not open that video. Choose it again, or choose another."
          return
        }
        await recording.add(file: movie.file)
        try? FileManager.default.removeItem(at: movie.file)
      }
    }
  }

  private func read(_ work: @escaping @MainActor () async -> Void) {
    reading = true
    Task {
      await work()
      reading = false
    }
  }
}
