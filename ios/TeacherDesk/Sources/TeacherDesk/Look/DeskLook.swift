import SwiftUI

extension View {
  /// The house typeface, buttons and boxes to type in, for everything inside that names none of its own. The app's window
  /// has it, and what opens over a page takes it from the page.
  func deskLook() -> some View {
    font(.system(size: 13)).buttonStyle(.house).textFieldStyle(.house)
  }
}

public enum DeskStart {
  /// Asks for the typeface as the app starts, before the first window needs it.
  public static func readTypeface() { Typeface.start() }
}
