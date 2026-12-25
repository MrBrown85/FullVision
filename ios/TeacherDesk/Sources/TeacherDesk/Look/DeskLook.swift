import SwiftUI

extension View {
  /// The house typeface, buttons and boxes to type in, for everything inside that names none of its own. The app's window
  /// has it, and what opens over a page takes it from the page.
  func deskLook() -> some View {
    font(.system(size: 13)).buttonStyle(.house).textFieldStyle(.house).datePickerStyle(.house)
  }

  /// The Mac's own typeface, buttons and boxes to type in, and the cards as they were. The Dashboard has it, set once at
  /// its top, because Colin likes that page as it is (2026-12-25). What opens over the page has the house look.
  func macLook() -> some View { systemLook().environment(\.keepsMacLook, true) }

  /// For what macOS draws itself, as it does the window's top bar.
  func systemLook() -> some View {
    font(nil as Font?).buttonStyle(.automatic).textFieldStyle(.automatic).datePickerStyle(.automatic)
  }
}

extension EnvironmentValues {
  /// True inside `macLook`. The shared parts ask for it.
  @Entry var keepsMacLook = false
}

public enum DeskStart {
  /// Asks for the typeface as the app starts, before the first window needs it.
  public static func readTypeface() { Typeface.start() }

  /// A box is open over a page, and the app stays until it is answered, as it does under a system sheet.
  public static var holdsQuit: Bool { BoxWindow.holdsQuit }
}
