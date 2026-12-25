import AppKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// A file of a bulletin: its name, how many pages, and the first of them small (web/Pictures.tsx).
struct BulletinFile: View {
  let card: Rules.BulletinShown
  let file: Rules.BulletinFileShown
  let model: BulletinsModel

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(
        "\(Text(file.name).font(.system(size: Look.textBase, weight: .semibold)).foregroundStyle(Look.text)) \(file.pages)"
      )
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text2)
      if file.pictures > 0 {
        HStack(spacing: Look.space2) {
          ForEach(0..<Int(file.pictures), id: \.self) { page in
            PagePicture(name: "Page \(page + 1) of \(file.of)", model: model) {
              await model.data(card, file, page: page)
            }
          }
          if !file.more.isEmpty {
            Text(file.more).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
          }
        }
      }
    }
  }
}

/// A grey box until it is here. A press shows it full size.
private struct PagePicture: View {
  let name: String
  let model: BulletinsModel
  let load: () async -> Data?
  @State private var data: Data?
  @State private var image: NSImage?

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusXs)
    Button {
      if let data { model.picture = BulletinsModel.Picture(name: name, data: data) }
    } label: {
      Look.segTrack
        .overlay { if let image { Image(nsImage: image).resizable().scaledToFill() } }
        .frame(width: 84, height: 108)
        .clipShape(shape)
        .overlay { shape.strokeBorder(Look.border) }
        .contentShape(shape)
    }
    .buttonStyle(.bare)
    .disabled(image == nil)
    .accessibilityLabel(name)
    .task {
      guard image == nil, let data = await load() else { return }
      (self.data, image) = (data, NSImage(data: data))
    }
  }
}

/// One page, as large as the window allows.
struct PictureSheet: View {
  let picture: BulletinsModel.Picture
  @Environment(\.shutsBox) private var dismiss

  var body: some View {
    VStack(spacing: 0) {
      if let image = NSImage(data: picture.data) {
        Image(nsImage: image).resizable().scaledToFit().accessibilityLabel(picture.name)
      }
      Divider()
      HStack {
        Spacer()
        Button(Rules.ObservationsLabels.close) { dismiss() }.keyboardShortcut(.cancelAction)
      }
      .padding(Look.space3)
    }
    .frame(minWidth: 480, idealWidth: 720, minHeight: 480, idealHeight: 820)
  }
}
