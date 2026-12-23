import SwiftUI

/// A page of the student's work with the teacher's marks over it (s/work-marks.ts): a note's number opens its words
/// beside it, and the notes are written out under the page.
public struct MarkedPage: View {
  let image: UIImage
  let marking: Marking
  let label: String
  @State private var open: Int?

  public init(image: UIImage, marking: Marking, label: String) {
    (self.image, self.marking, self.label) = (image, marking, label)
  }

  public var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Image(uiImage: image).resizable().scaledToFit().accessibilityLabel(label)
        .overlay { GeometryReader { box in over(box.size) } }
        .clipShape(.rect(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).stroke(Color.hairline) }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(label)
      if !marking.notes.isEmpty {
        VStack(alignment: .leading, spacing: 8) {
          ForEach(marking.notes) { note in
            Button {
              open = note.number
            } label: {
              HStack(alignment: .firstTextBaseline, spacing: 10) {
                Pin(number: note.number).alignmentGuide(.firstTextBaseline) { $0[.bottom] - 7 }
                Text(note.text).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
              }
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Note \(note.number): \(note.text)")
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Notes on This Page")
      }
    }
  }

  private func over(_ size: CGSize) -> some View {
    ZStack(alignment: .topLeading) {
      Canvas { context, _ in
        for line in marking.lines {
          var path = Path()
          path.addLines(line.points.map { CGPoint(x: $0.x * size.width, y: $0.y * size.height) })
          let ink = Self.color(line.ink)
          context.stroke(
            path, with: .color(line.highlight ? ink.opacity(0.3) : ink),
            style: StrokeStyle(lineWidth: line.highlight ? 14 : 3, lineCap: .round, lineJoin: .round))
        }
      }
      .accessibilityHidden(true)
      ForEach(Array(marking.signs.enumerated()), id: \.offset) { _, sign in
        Text(sign.tick ? "✓" : "✗").font(.system(size: 26, weight: .heavy)).foregroundStyle(Self.color(sign.ink))
          .position(x: sign.at.x * size.width, y: sign.at.y * size.height)
          .accessibilityHidden(true)
      }
      ForEach(marking.notes) { note in
        Button {
          open = open == note.number ? nil : note.number
        } label: {
          Pin(number: note.number).frame(width: 44, height: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Note \(note.number)")
        .accessibilityHint(note.text)
        .popover(
          isPresented: Binding {
            open == note.number
          } set: {
            if !$0 { open = nil }
          }
        ) {
          Text(note.text).fixedSize(horizontal: false, vertical: true).frame(width: 260, alignment: .leading).padding()
            .presentationCompactAdaptation(.popover)
        }
        .position(x: note.at.x * size.width, y: note.at.y * size.height)
      }
    }
    .frame(width: size.width, height: size.height)
  }

  /// The web page's inks (s/page-view.css): Apple's red, green and blue, darkened to read on paper.
  public static func color(_ ink: Marking.Ink) -> Color {
    switch ink {
    case .red: Color(hex: 0xD70015)
    case .green: Color(hex: 0x248A3D)
    case .blue: Color(hex: 0x0040DD)
    }
  }
}

/// A note's number, as the teacher's pin shows it.
private struct Pin: View {
  let number: Int

  var body: some View {
    Text("\(number)").font(.system(size: 14, weight: .heavy)).foregroundStyle(.white)
      .frame(width: 26, height: 26)
      .background(Circle().fill(MarkedPage.color(.red)).shadow(color: .black.opacity(0.3), radius: 1.5, y: 1))
  }
}
