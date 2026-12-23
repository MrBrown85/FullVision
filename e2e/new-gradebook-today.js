/** Where a link to today's FullVision goes, pressed as a teacher does. Never pressed in WebKit: on a Mac with FullVision
    added to the Dock, the link opens that app, on the live site. */
export async function addressOf(link, browserName) {
  if (browserName === 'webkit') return new URL(await link.getAttribute('href'));
  const page = link.page();
  const asked = page.waitForRequest(/fullvision\.ca/);
  await page.route('https://fullvision.ca/**', route => route.fulfill({ body: '' }));
  await link.click();
  return new URL((await asked).url());
}
