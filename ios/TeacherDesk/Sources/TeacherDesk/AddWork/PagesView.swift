import SwiftUI
import TeacherKit

private typealias Labels = Rules.AddWorkLabels

/// A page full size, over everything. The arrows go through the pages, and Space or Escape closes it.
struct PagesView: View {
  let viewed: AddWorkModel.Viewed
  let model: AddWorkModel
  @Environment(\.dismiss) private var dismiss
  @State private var at: Int
  @FocusState private var isIn: Bool

  init(viewed: AddWorkModel.Viewed, model: AddWorkModel) {
    (self.viewed, self.model) = (viewed, model)
    _at = State(initialValue: viewed.at)
  }

  private var place: String {
    let name = viewed.pages[at].name
    return viewed.pages.count > 1 ? "\(name) · \(at + 1) of \(viewed.pages.count)" : name
  }

  var body: some View {
    VStack(spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        Text(viewed.title).bold().lineLimit(1)
        Text(place).foregroundStyle(Look.text2).spoken(place)
        Spacer(minLength: 0)
        if viewed.pages.count > 1 {
          Button(Labels.previousPage, systemImage: "chevron.left") { step(-1) }.disabled(at == 0)
          Button(Labels.nextPage, systemImage: "chevron.right") { step(1) }.disabled(at == viewed.pages.count - 1)
        }
        Button(Labels.close) { dismiss() }.keyboardShortcut(.cancelAction).labelStyle(.titleOnly)
      }
      .labelStyle(.iconOnly)
      SheetPicture(address: viewed.pages[at].look.photo, model: model)
        .background(Look.bg)
        .accessibilityHidden(false)
        .accessibilityLabel(viewed.pages[at].name)
      Text(Labels.viewKeys).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
    }
    .padding(Look.space4)
    .frame(minWidth: 620, idealWidth: 860, minHeight: 560, idealHeight: 900)
    .focusable().focusEffectDisabled().focused($isIn)
    .onAppear { isIn = true }
    .onKeyPress(.leftArrow) { step(-1) }
    .onKeyPress(.rightArrow) { step(1) }
    .onKeyPress(.space) {
      dismiss()
      return .handled
    }
  }

  @discardableResult private func step(_ by: Int) -> KeyPress.Result {
    at = min(max(0, at + by), viewed.pages.count - 1)
    return .handled
  }
}

/// × on a file.
struct TakeOff: View {
  let id: String
  let name: String
  let model: AddWorkModel

  var body: some View {
    Button {
      model.act { [id] in try await $0.fileDid(.takeOff, fileId: id, to: "") }
    } label: {
      Image(systemName: "xmark").imageScale(.small).frame(width: 18, height: 22).contentShape(.rect)
    }
    .buttonStyle(.plain)
    .foregroundStyle(Look.text2)
    .help(Labels.takeOff)
    .accessibilityLabel("\(Labels.takeOff): \(name)")
  }
}

/// A file's first page, small, which opens its pages full size.
struct SeeFile: View {
  let id: String
  let name: String
  let model: AddWorkModel

  var body: some View {
    Button {
      model.see(id, named: name)
    } label: {
      SheetPicture(address: model.looks(of: id).first?.thumb, model: model).frame(width: 34, height: 44)
        .background(Look.bg)
        .clipShape(.rect(cornerRadius: Look.radiusXs))
        .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.border) }
    }
    .buttonStyle(.plain)
    .help(Labels.seeFull)
    .accessibilityLabel("\(Labels.seeFull): \(name)")
  }
}

/// A page's picture, once it has been opened.
struct SheetPicture: View {
  let address: String?
  let model: AddWorkModel
  var isTop = false
  @State private var image: NSImage?

  var body: some View {
    ZStack {
      if let image { Image(nsImage: image).resizable().scaledToFit() }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .task(id: address) {
      guard let address else { return image = nil }
      let made = await model.picture(address, isTop: isTop)
      if !Task.isCancelled { image = made }
    }
    .accessibilityHidden(true)
  }
}
