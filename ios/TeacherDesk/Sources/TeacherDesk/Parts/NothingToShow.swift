import SwiftUI

/// Why a page or a list has nothing on it: there is none, nothing matches, or it didn't load, which can be tried again.
struct NothingToShow: View {
  let title: String
  var hint = ""
  var tryAgain: (() -> Void)?

  var body: some View {
    VStack(spacing: Look.space1) {
      Text(title).font(.system(size: Look.textMd, weight: .semibold))
      if !hint.isEmpty { Text(hint).font(.system(size: Look.textBase)).foregroundStyle(Look.text2) }
      if let tryAgain { Button(Shared.tryAgain, action: tryAgain).padding(.top, Look.space3) }
    }
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .padding(.vertical, Look.space12)
  }
}
