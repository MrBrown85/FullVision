import SwiftUI

/// Where a bulletin starts, as Messages has its text field: a camera for a photo or a scanned page, then the field. Words
/// written and not yet posted show in it.
struct BulletinBox: View {
  let model: Bulletins

  var body: some View {
    HStack(spacing: 0) {
      Button {
        model.sheet = .photo
      } label: {
        Image(systemName: "camera.fill").font(.body).foregroundStyle(Color.action)
          .frame(width: 52).frame(maxHeight: .infinity).contentShape(.rect)
      }
      .accessibilityLabel("Post a Photo")
      Button {
        model.sheet = .write(model.box())
      } label: {
        Text(unposted.isEmpty ? "Write a Bulletin" : unposted)
          .foregroundStyle(unposted.isEmpty ? Color.ink2 : Color.ink)
          .lineLimit(1)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
          .padding(.trailing, 16).contentShape(.rect)
      }
      .accessibilityLabel("Write a Bulletin")
      .accessibilityValue(unposted)
    }
    .font(.body)
    .buttonStyle(.plain)
  }

  /// Read with the sheet, so it is right again each time the sheet closes.
  private var unposted: String {
    guard model.sheet == nil, let draft = model.written[model.cid] else { return "" }
    return draft.words.split(whereSeparator: \.isWhitespace).joined(separator: " ")
  }
}
