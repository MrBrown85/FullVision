// The first that fits is the answer: Edge calls itself Chrome too, and Chrome calls itself Safari.
const BROWSERS: readonly (readonly [string, RegExp])[] = [
  ['Edge', /Edg\/(\d+)/],
  ['Firefox', /Firefox\/(\d+)/],
  ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
  ['Safari', /Version\/(\d+).*Safari/],
];
const SYSTEMS: readonly (readonly [string, RegExp])[] = [
  ['iPadOS', /iPad/],
  ['iOS', /iPhone/],
  ['Android', /Android/],
  ['ChromeOS', /CrOS/],
  ['macOS', /Mac OS X/],
  ['Windows', /Windows/],
  ['Linux', /Linux/],
];

/** "Chrome 131 on macOS", from what a browser calls itself: enough to find a fault by, and no more. */
export function browserWords(userAgent: string): string {
  const browser = BROWSERS.find(([, fits]) => fits.test(userAgent));
  const system = SYSTEMS.find(([, fits]) => fits.test(userAgent));
  const name = browser ? `${browser[0]} ${browser[1].exec(userAgent)?.[1]}` : 'Browser';
  return system ? `${name} on ${system[0]}` : name;
}
