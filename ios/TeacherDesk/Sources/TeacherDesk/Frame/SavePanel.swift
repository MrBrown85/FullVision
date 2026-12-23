import SwiftUI
import UniformTypeIdentifiers

/// Saves a file where the teacher says, through the Mac's own panel. If it can't be written, the Mac says why.
struct SavePanel {
  #if os(macOS)
  /// Nil for Cancel.
  var ask: @MainActor (String) async -> URL? = { name in
    let panel = NSSavePanel()
    panel.nameFieldStringValue = name
    panel.allowedContentTypes = [UTType(filenameExtension: URL(filePath: name).pathExtension)].compactMap(\.self)
    // There is no main window while the teacher is in another app, as they may be by the time a long file is made.
    let window = NSApp.mainWindow
    let answer = if let window { await panel.beginSheetModal(for: window) } else { await panel.begin() }
    return answer == .OK ? panel.url : nil
  }
  var tell: @MainActor (any Error) async -> Void = { error in
    guard let window = NSApp.mainWindow else { return }
    await NSAlert(error: error).beginSheetModal(for: window)
  }
  #else
  var ask: @MainActor (String) async -> URL? = { _ in nil }
  var tell: @MainActor (any Error) async -> Void = { _ in }
  #endif

  @MainActor
  func save(_ name: String, _ file: Data) async {
    guard let url = await ask(name) else { return }
    do {
      try file.write(to: url, options: .atomic)
    } catch {
      await tell(error)
    }
  }
}

extension EnvironmentValues {
  @Entry var savePanel = SavePanel()
}
