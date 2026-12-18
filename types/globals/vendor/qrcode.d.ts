// What vendor/qrcode.js sets for other files to use, as the type check sees it.
// qrcode-generator, which the QR Codes page loads (teacher/router.ts).
declare var qrcode: (typeNumber: number, errorCorrectionLevel: string) => QrCodeMaker;
