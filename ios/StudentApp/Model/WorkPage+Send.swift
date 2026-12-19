import FullVisionKit
import StudentAPI

extension WorkPage {
  var size: SendPage { SendPage(width: width, height: height, bytes: jpeg.count, thumb_bytes: thumb.count, from: from) }
}
