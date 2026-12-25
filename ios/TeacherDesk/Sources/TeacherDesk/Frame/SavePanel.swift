import AppKit
import SwiftUI
import UniformTypeIdentifiers

/// Saves a file where the teacher says, through the Mac's own panel. If it can't be written, the Mac says why.
struct SavePanel {
  /// Nil for Cancel.
  var ask: @MainActor (String) async -> URL? = { name in
    let panel = NSSavePanel()
    panel.nameFieldStringValue = name
    panel.allowedContentTypes = [UTType(filenameExtension: URL(filePath: name).pathExtension)].compactMap(\.self)
    // There is no main window while the teacher is in another app, as they may be by the time a long file is made.
    let window = NSApp.mainWindow?.front
    let answer = if let window { await panel.beginSheetModal(for: window) } else { await panel.begin() }
    return answer == .OK ? panel.url : nil
  }
  var tell: @MainActor (any Error) async -> Void = { error in
    guard let window = NSApp.mainWindow?.front else { return }
    await NSAlert(error: error).beginSheetModal(for: window)
  }

  /// Answers whether it is there.
  @MainActor
  @discardableResult
  func save(_ name: String, _ file: Data) async -> Bool {
    guard let url = await ask(name) else { return false }
    do {
      try file.write(to: url, options: .atomic)
      return true
    } catch {
      await tell(error)
      return false
    }
  }
}

extension EnvironmentValues {
  @Entry var savePanel = SavePanel()
}
