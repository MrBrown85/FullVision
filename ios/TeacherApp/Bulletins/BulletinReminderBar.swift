import FullVisionKit
import SwiftUI

/// The pinned reminder held at the top, as students have it. The circle hides it on this phone only.
struct BulletinReminderBar: View {
  let reminder: BulletinItem
  let open: () -> Void
  let hide: () -> Void

  var body: some View {
    HStack(spacing: 10) {
      Button(action: open) {
        HStack(spacing: 10) {
          Image(systemName: "pin.fill").accessibilityHidden(true)
          VStack(alignment: .leading, spacing: 2) {
            Text(words).font(.subheadline.bold()).lineLimit(2).multilineTextAlignment(.leading)
            if let day = BulletinDraft.day.date(from: reminder.until) {
              Text("Until " + day.formatted(.dateTime.weekday(.wide))).font(.footnote.weight(.semibold))
            }
          }
          Spacer(minLength: 0)
        }
        .contentShape(.rect)
      }
      .accessibilityHint("Shows the reminder")
      Button("Hide This Reminder", systemImage: "circle", action: hide)
        .labelStyle(.iconOnly)
        .font(.title2)
        .frame(minWidth: 44, minHeight: 44)
    }
    .buttonStyle(.plain)
    .padding(.vertical, 8)
    .padding(.leading, 14)
    .padding(.trailing, 6)
    .foregroundStyle(Color(hex: 0x2B1D00))
    .background(Color(hex: 0xFFC400), in: .rect(cornerRadius: 16))
    .padding(.horizontal, 12)
    .padding(.bottom, 4)
  }

  private var words: String {
    let line = reminder.body.split(separator: "\n").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? ""
    return line.isEmpty ? "Reminder" : line
  }
}
