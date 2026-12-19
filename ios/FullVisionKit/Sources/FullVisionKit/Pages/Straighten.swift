import CoreImage
import CoreImage.CIFilterBuiltins
import Vision

/// A photo of a page, squared up: Apple's Vision finds the edges of the sheet of paper in the picture, and Core Image straightens
/// and crops it to the sheet, as the document camera does. Only for a photo chosen from the library or shared in: the
/// camera has already done it. A photo with no clear page in it, or one that is already all page, is left as it is.
public enum Straighten {
  /// How sure Vision must be that it found a page.
  public static let sure: Float = 0.8

  public static func page(_ image: CGImage) -> CGImage? {
    // The edges of the sheet: the largest four-sided shape, nearly square at its corners, of a page's proportions.
    let request = VNDetectRectanglesRequest()
    (request.maximumObservations, request.minimumSize, request.minimumConfidence) = (1, 0.3, sure)
    (request.minimumAspectRatio, request.maximumAspectRatio, request.quadratureTolerance) = (0.4, 1, 25)
    guard (try? VNImageRequestHandler(cgImage: image).perform([request])) != nil, let found = request.results?.first
    else { return nil }
    let (w, h) = (Double(image.width), Double(image.height))
    // Vision's corners are 0 to 1 from the bottom left, as Core Image counts.
    let corner = { (p: CGPoint) in CGPoint(x: p.x * w, y: p.y * h) }
    let (tl, tr, br, bl) = (
      corner(found.topLeft), corner(found.topRight), corner(found.bottomRight), corner(found.bottomLeft)
    )
    // A page that fills nearly all the photo is already squared enough; a tiny one is probably not the work.
    let share = area([tl, tr, br, bl]) / (w * h)
    guard share > 0.2, share < 0.9 else { return nil }
    let filter = CIFilter.perspectiveCorrection()
    filter.inputImage = CIImage(cgImage: image)
    (filter.topLeft, filter.topRight, filter.bottomRight, filter.bottomLeft) = (tl, tr, br, bl)
    guard let out = filter.outputImage else { return nil }
    return CIContext().createCGImage(out, from: out.extent)
  }

  /// The area inside four corners, in order around.
  public static func area(_ points: [CGPoint]) -> Double {
    let pairs = zip(points, points.dropFirst() + [points[0]])
    return abs(pairs.reduce(0.0) { $0 + Double($1.0.x * $1.1.y - $1.1.x * $1.0.y) }) / 2
  }
}
