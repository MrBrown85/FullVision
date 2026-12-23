import SwiftUI
import TeacherKit

/// A line across the top while there is no internet. Each page has it at its own top: above the Gradebook and the panel
/// beside it, macOS takes the page's tools for something scrolled under the toolbar, and fades them.
struct OfflineLine: View {
  @Environment(Desk.self) private var desk

  var body: some View {
    VStack(spacing: 0) {
      if desk.isOffline {
        Text(Shared.offline)
          .font(.system(size: Look.textXs, weight: .semibold))
          .foregroundStyle(Look.noticeText)
          .frame(maxWidth: .infinity)
          .padding(.vertical, 6)
          .background(Look.noticeBg, ignoresSafeAreaEdges: [])
          .overlay(alignment: .bottom) { Look.noticeEdge.frame(height: 1) }
      }
    }
    .spoken(desk.isOffline ? Shared.offline : nil)
  }
}

/// In the corner of every page when this copy of FullVision is too old to save. It blocks nothing. The sync dot brings it
/// back once it is put away.
struct UpdatedCard: View {
  static let words = "Install the newest FullVision to finish saving. Changes waiting to save are kept on this Mac."
  static let said = "\(Shared.updated). \(words)"

  @Environment(Desk.self) private var desk

  private var isShown: Bool { desk.isTooOld && !desk.isUpdatePutAway }

  var body: some View {
    VStack {
      if isShown {
        VStack(alignment: .leading, spacing: Look.space1) {
          Text(Shared.updated).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
          Text(Self.words).fixedSize(horizontal: false, vertical: true)
          Button("OK") { desk.isUpdatePutAway = true }
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(.top, Look.space3)
        }
        .padding(Look.space5)
        .frame(width: 360)
        .background {
          RoundedRectangle(cornerRadius: Look.radiusXl)
            .fill(Look.surface)
            .strokeBorder(Look.border)
            .shadow(color: .black.opacity(0.18), radius: 16, y: 8)
        }
        .padding(Look.space6)
      }
    }
    .spoken(isShown ? Self.said : nil)
  }
}
