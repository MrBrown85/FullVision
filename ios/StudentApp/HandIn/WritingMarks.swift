import UIKit

/// Highlight, Superscript, Subscript and Symbols in Write It Here (s/writing-symbols.ts, s/writing-marks-edit.ts; W1 of
/// docs/plans/audio-submissions-plan.md): the same four colours and the same symbols as the web page, kept in the
/// writing as the web page keeps them (RichText), so a draft moves between the two with every mark.
extension Editing {
  /// The web page's colours, in its order.
  static let colours: [(key: String, name: String)] = [("y", "Yellow"), ("g", "Green"), ("b", "Blue"), ("p", "Pink")]

  /// The web page's symbols, by group (s/writing-symbols.ts).
  static let symbols: [(group: String, each: [(String, String)])] = [
    (
      "Math",
      [
        ("×", "Times"), ("÷", "Divided By"), ("±", "Plus or Minus"), ("≈", "About Equal To"), ("≠", "Not Equal To"),
        ("≤", "Less Than or Equal To"), ("≥", "Greater Than or Equal To"), ("√", "Square Root"), ("π", "Pi"),
        ("°", "Degrees"), ("∞", "Infinity"), ("Δ", "Delta"), ("θ", "Theta"), ("µ", "Micro"), ("∑", "Sum"),
        ("∠", "Angle"), ("½", "One Half"), ("¼", "One Quarter"), ("¾", "Three Quarters"), ("→", "Arrow"),
        ("⊥", "Perpendicular"), ("∥", "Parallel"), ("%", "Percent"), ("′", "Prime"),
      ]
    ),
    (
      "Greek",
      [
        ("α", "Alpha"), ("β", "Beta"), ("γ", "Gamma"), ("δ", "Small Delta"), ("ε", "Epsilon"), ("ζ", "Zeta"),
        ("η", "Eta"), ("θ", "Theta"), ("λ", "Lambda"), ("μ", "Mu"), ("π", "Pi"), ("ρ", "Rho"), ("σ", "Small Sigma"),
        ("τ", "Tau"), ("φ", "Phi"), ("ω", "Small Omega"), ("Γ", "Capital Gamma"), ("Δ", "Delta"),
        ("Θ", "Capital Theta"), ("Λ", "Capital Lambda"), ("Σ", "Capital Sigma"), ("Φ", "Capital Phi"),
        ("Ψ", "Capital Psi"), ("Ω", "Omega"),
      ]
    ),
    (
      "Arrows",
      [
        ("→", "Arrow"), ("←", "Left Arrow"), ("↑", "Up Arrow"), ("↓", "Down Arrow"), ("↔", "Left Right Arrow"),
        ("⇌", "Equilibrium Arrows"), ("⇒", "Implies"), ("⇔", "If and Only If"), ("↗", "Up Right Arrow"),
        ("↘", "Down Right Arrow"), ("↙", "Down Left Arrow"), ("↖", "Up Left Arrow"), ("↕", "Up Down Arrow"),
        ("↺", "Counterclockwise"), ("↻", "Clockwise"), ("↦", "Maps To"),
      ]
    ),
  ]

  /// Highlight, Superscript and Subscript, on the words chosen or on what is typed next.
  var marksItem: UIBarButtonItem {
    let colours = Self.colours.map { colour in
      UIAction(title: colour.name, image: Self.swatch(colour.key)) { [weak self] _ in self?.highlight(colour.key) }
    }
    let none = UIAction(title: "No Highlight", image: UIImage(systemName: "circle.slash")) { [weak self] _ in
      self?.highlight(nil)
    }
    let menu = UIMenu(children: [
      UIMenu(title: "Highlight", image: UIImage(systemName: "highlighter"), children: colours + [none]),
      UIAction(title: "Superscript", image: UIImage(systemName: "textformat.superscript")) { [weak self] _ in
        self?.raise("sup")
      },
      UIAction(title: "Subscript", image: UIImage(systemName: "textformat.subscript")) { [weak self] _ in
        self?.raise("sub")
      },
    ])
    let item = UIBarButtonItem(image: UIImage(systemName: "highlighter"), menu: menu)
    item.accessibilityLabel = "Highlight and Raise"
    return item
  }

  /// Symbols: a character typed where the caret is, like any letter.
  var symbolsItem: UIBarButtonItem {
    let groups = Self.symbols.map { group in
      UIMenu(
        title: group.group,
        children: group.each.map { symbol, name in
          UIAction(title: symbol + "  " + name) { [weak self] _ in self?.view?.insertText(symbol) }
        })
    }
    let item = UIBarButtonItem(image: UIImage(systemName: "x.squareroot"), menu: UIMenu(children: groups))
    item.accessibilityLabel = "Symbols"
    return item
  }

  /// A colour on the words chosen, or none; with nothing chosen, on what is typed next.
  func highlight(_ key: String?) {
    guard let view else { return }
    let colour = key.flatMap { RichText.highlights[$0] }
    let range = view.selectedRange
    if range.length == 0 {
      var look = view.typingAttributes
      (look[.fvHighlight], look[.backgroundColor]) = (key, colour)
      view.typingAttributes = look
      return
    }
    let text = view.textStorage
    text.beginEditing()
    if let key, let colour {
      text.addAttributes([.fvHighlight: key, .backgroundColor: colour], range: range)
    } else {
      text.removeAttribute(.fvHighlight, range: range)
      text.removeAttribute(.backgroundColor, range: range)
    }
    text.endEditing()
    changed()
  }

  /// Raised or lowered, smaller, as the web page draws them; chosen again, back to the line.
  func raise(_ way: String) {
    guard let view else { return }
    let range = view.selectedRange
    let now =
      range.length > 0
      ? view.textStorage.attribute(.fvRaise, at: range.location, effectiveRange: nil) as? String
      : view.typingAttributes[.fvRaise] as? String
    let next = now == way ? nil : way
    if range.length == 0 {
      view.typingAttributes = Self.raised(view.typingAttributes, next)
      return
    }
    let text = view.textStorage
    text.beginEditing()
    text.enumerateAttributes(in: range) { look, part, _ in text.setAttributes(Self.raised(look, next), range: part) }
    text.endEditing()
    changed()
  }

  private static func raised(_ look: [NSAttributedString.Key: Any], _ way: String?)
    -> [NSAttributedString.Key: Any]
  {
    var out = look
    let font = (look[.font] as? UIFont) ?? RichText.font("p")
    let plain = font.withSize(look[.fvRaise] == nil ? font.pointSize : font.pointSize / 0.75)
    out[.font] = way == nil ? plain : plain.withSize(plain.pointSize * 0.75)
    (out[.fvRaise], out[.baselineOffset]) = (way, way.map { $0 == "sup" ? 6 : -3 })
    return out
  }

  private static func swatch(_ key: String) -> UIImage? {
    UIImage(systemName: "circle.fill")?.withTintColor(
      RichText.highlights[key] ?? .yellow, renderingMode: .alwaysOriginal)
  }
}
