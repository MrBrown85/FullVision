import FullVisionKit
import SwiftUI

/// Every tab, for a teacher with no classes: a new account, until a class is made on the computer. The class opens here
/// by itself once it has come. The loading screen's bars and its turning lines, with what to do above them (Colin, Jan 2
/// 2027).
struct NoClasses: View {
  var body: some View {
    VStack(spacing: 24) {
      LoadingLogo().accessibilityHidden(true)
      VStack(spacing: 8) {
        Text("No Classes Yet").font(.title2.bold()).foregroundStyle(Color.ink)
        Text("Create a class on your computer at fullvision.ca.").foregroundStyle(Color.ink2)
      }
      .multilineTextAlignment(.center)
      TurningLine(.noClasses).accessibilityHidden(true)
    }
    .padding(24)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color.page)
    .navigationBarTitleDisplayMode(.inline)
  }
}
