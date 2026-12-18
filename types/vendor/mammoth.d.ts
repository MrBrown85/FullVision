// The part of mammoth (vendor/mammoth/mammoth.browser.min.js) the Word reader calls.
interface MammothLib {
  images: {
    imgElement(
      read: (img: { read(): Promise<ArrayBuffer>; contentType?: string }) => Promise<{ src: string }>,
    ): unknown;
  };
  convertToHtml(
    input: { arrayBuffer: ArrayBuffer },
    opts: { styleMap: string[]; convertImage: unknown },
  ): Promise<{ value: string }>;
}

interface Window {
  mammoth?: MammothLib;
}
