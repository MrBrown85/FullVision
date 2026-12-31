/* kept-file.ts: a document handed in and kept as it is (Pages, Word 97, PowerPoint, Excel, Keynote, Numbers), and the app that
   reads each. */
export const KINDS = {
  pages: { what: 'Pages File', app: 'Pages', button: 'Download the Pages File' },
  doc: { what: 'Older Word File', app: 'Word', button: 'Download the Word File' },
  // 2026121901 (Colin, Dec 19 2026: "powerpoint files and excel docs as well"), with Apple's two beside Pages.
  pptx: { what: 'PowerPoint File', app: 'PowerPoint', button: 'Download the PowerPoint File' },
  ppt: { what: 'Older PowerPoint File', app: 'PowerPoint', button: 'Download the PowerPoint File' },
  xlsx: { what: 'Excel File', app: 'Excel', button: 'Download the Excel File' },
  xls: { what: 'Older Excel File', app: 'Excel', button: 'Download the Excel File' },
  key: { what: 'Keynote File', app: 'Keynote', button: 'Download the Keynote File' },
  numbers: { what: 'Numbers File', app: 'Numbers', button: 'Download the Numbers File' },
};
