import AppKit

/// Sends the keyboard to a button. Without the Mac's Keyboard Navigation no button takes it, and asking would send it to
/// the page's first box.
@MainActor
func toButton(_ go: () -> Void) { if NSApp.isFullKeyboardAccessEnabled { go() } }
