import { expect, test, vi } from 'vitest';
import { sendReport } from '../../../data-api/report.ts';
import { attachedWords, canSend, LONGEST, report, reportTyped, wholeReport } from '../model/report.ts';

vi.mock('../../../data-api/report.ts', () => ({ sendReport: vi.fn() }));

const attached = { page: 'Gradebook', version: 'a1b2', browser: 'Chrome 131 on macOS' };

test('waits for some words', () => {
  expect(canSend(' \n')).toBe(false);
  expect(canSend('Print is blank.')).toBe(true);
});

test('names the page, the version and the browser, and copies them under what was typed', () => {
  const words = 'Page: Gradebook · FullVision a1b2 · Chrome 131 on macOS';
  expect(attachedWords(attached)).toBe(words);
  expect(attachedWords({ ...attached, version: '' })).toBe('Page: Gradebook · FullVision · Chrome 131 on macOS');
  expect(wholeReport(' Print is blank. ', attached)).toBe(`Print is blank.\n\n${words}`);
  expect(wholeReport('', attached)).toBe(words);
});

test('gives the Mac all of that at once, and no more words than the server keeps', () => {
  expect(reportTyped('x'.repeat(LONGEST + 1), attached)).toEqual({
    typed: 'x'.repeat(LONGEST),
    canSend: true,
    attached: attachedWords(attached),
    whole: wholeReport('x'.repeat(LONGEST + 1), attached),
  });
});

test('sends those and nothing else, and says whether it has gone or waits here', async () => {
  vi.mocked(sendReport).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  expect(await report(' Print is blank. ', attached)).toBe('The report has been sent.');
  expect(sendReport).toHaveBeenCalledWith({
    page: 'Gradebook',
    message: 'Print is blank.',
    browser: 'Chrome 131 on macOS',
    appVersion: 'a1b2',
  });
  expect(await report('Again', attached)).toBe(
    'The report is saved on this device and will be sent when the connection allows.',
  );
});
