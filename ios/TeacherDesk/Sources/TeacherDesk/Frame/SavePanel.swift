import AppKit
import SwiftUI
import UniformTypeIdentifiers

/// Saves a spreadsheet where the teacher says, through the Mac's own panel. If it can't be written, the Mac says why.
struct SavePanel {
  /// Nil for Cancel.
  var ask: @MainActor (String) async -> URL? = { name in
    guard let window = NSApp.mainWindow else { return nil }
    let panel = NSSavePanel()
    panel.nameFieldStringValue = name
    panel.allowedContentTypes = [.commaSeparatedText]
    return await panel.beginSheetModal(for: window) == .OK ? panel.url : nil
  }
  var tell: @MainActor (any Error) async -> Void = { error in
    guard let window = NSApp.mainWindow else { return }
    await NSAlert(error: error).beginSheetModal(for: window)
  }

  @MainActor
  func save(_ name: String, _ text: String) async {
    guard let url = await ask(name) else { return }
    do {
      try Data(text.utf8).write(to: url, options: .atomic)
    } catch {
      await tell(error)
    }
  }
}

extension EnvironmentValues {
  @Entry var savePanel = SavePanel()
}
