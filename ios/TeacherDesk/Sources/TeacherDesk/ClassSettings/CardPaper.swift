import CoreImage.CIFilterBuiltins
import PDFKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsPageLabels

/// Letter pages drawn by SwiftUI, as a PDF for the Mac's print window.
@MainActor
enum PagesPaper {
  static let size = CGSize(width: 612, height: 792)

  static func pdf(_ pages: [some View]) -> Data {
    let data = NSMutableData()
    var box = CGRect(origin: .zero, size: size)
    guard let consumer = CGDataConsumer(data: data), let context = CGContext(consumer: consumer, mediaBox: &box, nil)
    else { return Data() }
    for page in pages {
      let drawn = ImageRenderer(
        content: page.frame(width: size.width, height: size.height).foregroundStyle(.black).background(.white)
          .environment(\.colorScheme, .light))
      drawn.render { _, draw in
        context.beginPDFPage(nil)
        draw(context)
        context.endPDFPage()
      }
    }
    context.closePDF()
    return data as Data
  }

  /// Pieces one under another on as many pages as they need. One longer than a page is made to fit it.
  static func pdf(flowing blocks: [AnyView]) -> Data {
    let room = CGSize(width: size.width - 72, height: size.height - 72)
    let gap: CGFloat = 12
    var pages: [[AnyView]] = [[]]
    var used: CGFloat = 0
    for block in blocks {
      let sized = AnyView(
        block.frame(width: room.width, alignment: .leading).environment(\.colorScheme, .light))
      let height = ImageRenderer(content: sized).nsImage?.size.height ?? 0
      if used > 0, used + gap + height > room.height {
        pages.append([])
        used = 0
      }
      let scale = min(1, room.height / max(height, 1))
      pages[pages.count - 1].append(
        scale < 1
          ? AnyView(sized.scaleEffect(scale, anchor: .topLeading).frame(height: room.height, alignment: .topLeading))
          : sized)
      used += min(height, room.height) + gap
    }
    return pdf(
      pages.map { blocks in
        VStack(alignment: .leading, spacing: gap) { ForEach(blocks.indices, id: \.self) { blocks[$0] } }
          .font(.system(size: 11))
          .padding(36)
          .frame(width: size.width, height: size.height, alignment: .topLeading)
      })
  }

  /// At full size, so stickers line up. False for Cancel.
  @discardableResult
  static func print(_ pdf: Data, named name: String, in panel: PrintPanel) async -> Bool {
    guard let window = NSApp.keyWindow ?? NSApp.mainWindow else { return false }
    let info = NSPrintInfo()
    info.paperSize = size
    (info.topMargin, info.bottomMargin, info.leftMargin, info.rightMargin) = (0, 0, 0, 0)
    guard
      let job = PDFDocument(data: pdf)?.printOperation(for: info, scalingMode: .pageScaleNone, autoRotate: false)
    else { return false }
    job.jobTitle = name
    return await panel.run(job, window)
  }
}

/// A QR code, black on whatever is under it. `isTough` is the small kind a scan reads off paper.
struct QrCode: Shape {
  private let dark: [CGPoint]
  private let side: Int

  init(_ text: String, isTough: Bool = false) {
    let filter = CIFilter.qrCodeGenerator()
    filter.message = Data(text.utf8)
    filter.correctionLevel = isTough ? "Q" : "M"
    guard let image = filter.outputImage, let drawn = CIContext().createCGImage(image, from: image.extent) else {
      (dark, side) = ([], 1)
      return
    }
    let bits = NSBitmapImageRep(cgImage: drawn)
    var points: [CGPoint] = []
    for y in 0..<bits.pixelsHigh {
      for x in 0..<bits.pixelsWide where (bits.colorAt(x: x, y: y)?.brightnessComponent ?? 1) < 0.5 {
        points.append(CGPoint(x: x, y: y))
      }
    }
    // The maker leaves a white edge.
    let edge = points.map(\.x).min() ?? 0
    dark = points.map { CGPoint(x: $0.x - edge, y: $0.y - edge) }
    side = Int((points.map(\.x).max() ?? 0) - edge) + 1
  }

  func path(in rect: CGRect) -> Path {
    let step = min(rect.width, rect.height) / CGFloat(max(side, 1))
    return Path { path in
      for point in dark {
        path.addRect(
          CGRect(x: rect.minX + point.x * step, y: rect.minY + point.y * step, width: step + 0.02, height: step + 0.02))
      }
    }
  }
}

/// One card, as it prints: black on white, the student's name, and the two ways in
/// (features/class-settings/web/CardFace.tsx).
struct CardFace: View {
  let face: Rules.CardFaceNow

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(alignment: .top, spacing: 9) {
        VStack(alignment: .leading, spacing: 0) {
          Text(face.name).font(.system(size: 16, weight: .bold)).minimumScaleFactor(0.6).lineLimit(2)
          Text(face.className).lineLimit(1)
        }
        Spacer(minLength: 0)
        VStack(alignment: .trailing, spacing: 0) {
          Text(Labels.studentCard).bold()
          Text(face.number)
        }
        .fixedSize()
      }
      .font(.system(size: 9.5))
      Rectangle().frame(height: 1.5)
      HStack(spacing: 10) {
        QrCode(face.address).fill(.black).frame(width: 97, height: 97).accessibilityLabel("QR code for \(face.name)")
        VStack(alignment: .leading, spacing: 4) {
          Text(Labels.scanMe).font(.system(size: 10))
          Text(face.noCamera).font(.system(size: 7.5))
          code(face.code)
          if !face.password.isEmpty {
            Text(Labels.password).font(.system(size: 7.5))
            code(face.password)
          }
        }
        .fixedSize(horizontal: false, vertical: true)
      }
      .frame(maxHeight: .infinity)
    }
    .foregroundStyle(.black)
    .padding(9)
    .background(.white)
  }

  private func code(_ words: String) -> some View {
    Text(words).font(.system(size: 17, weight: .bold, design: .monospaced)).tracking(1.5).lineLimit(1)
      .minimumScaleFactor(0.6)
  }

  /// Eight to a letter page, to cut apart.
  static func pages(_ faces: [Rules.CardFaceNow]) -> [CardPage] {
    stride(from: 0, to: faces.count, by: 8).map { CardPage(faces: Array(faces[$0..<min($0 + 8, faces.count)])) }
  }
}

struct CardPage: View {
  let faces: [Rules.CardFaceNow]

  var body: some View {
    let cut = StrokeStyle(lineWidth: 0.5, dash: [3])
    ZStack(alignment: .topLeading) {
      ForEach(Array(faces.enumerated()), id: \.element.id) { at, face in
        CardFace(face: face).frame(width: 288, height: 189)
          .offset(x: CGFloat(at % 2) * 288, y: CGFloat(at / 2) * 189)
      }
      Path { path in
        path.move(to: CGPoint(x: 288, y: 0))
        path.addLine(to: CGPoint(x: 288, y: 756))
        for row in 1...3 {
          path.move(to: CGPoint(x: 0, y: CGFloat(row) * 189))
          path.addLine(to: CGPoint(x: 576, y: CGFloat(row) * 189))
        }
      }
      .stroke(.black, style: cut)
    }
    .frame(width: 576, height: 756, alignment: .topLeading)
  }
}

/// One student's page of 80 stickers: the Avery 5167 sheet, labels of 1.75 by 0.5 inches, 4 across and 20 down
/// (features/class-settings/web/StickerSheet.tsx).
struct StickerSheet: View {
  let page: Rules.StickerPage
  /// With lines to cut along, for plain paper.
  let isPlain: Bool

  var body: some View {
    let code = QrCode(page.text, isTough: true)
    ZStack(alignment: .topLeading) {
      ForEach(0..<80, id: \.self) { at in
        HStack(spacing: 5) {
          code.fill(.black).frame(width: 31.7, height: 31.7)
          VStack(alignment: .leading, spacing: 0) {
            Text(page.name).font(.system(size: 11, weight: .bold))
            Text(page.className).font(.system(size: 7.5))
          }
          .lineLimit(1)
          Spacer(minLength: 0)
        }
        .padding(.leading, 3)
        .frame(width: 126, height: 36)
        .clipped()
        .overlay { if isPlain { Rectangle().stroke(.black, style: StrokeStyle(lineWidth: 0.5, dash: [2])) } }
        .offset(x: 20.25 + CGFloat(at % 4) * 148.5, y: 36 + CGFloat(at / 4) * 36)
      }
    }
    .frame(width: 612, height: 792, alignment: .topLeading)
    .foregroundStyle(.black)
    .background(.white)
  }
}
