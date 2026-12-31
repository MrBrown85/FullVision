import { appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { parseHTML } from 'linkedom';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function withDemo(on, fn) {
  var original = window.isDemoMode;
  window.isDemoMode = function () {
    return on;
  };
  try {
    return fn();
  } finally {
    window.isDemoMode = original;
  }
}

describe('Demo Mode pill', () => {
  it('is on the phone too, with the same sheet', () => {
    var bar = html => parseHTML(html).document.querySelector('.m-tabbar');
    var out = withDemo(false, () => bar(MComponents.tabBar('c1', { id: 'x' })));
    expect(out.querySelector('.m-tabbar-demo')).toBeNull();
    var inDemo = withDemo(true, () => bar(MComponents.tabBar('c1', { id: 'x' })));
    expect(inDemo.querySelector('.m-tabbar-demo').getAttribute('data-action')).toBe('m-demo-menu');
    // After the class name at the left, as the student page's header has it; then the sync dot and the menu.
    var kids = [...inDemo.querySelector('.m-tabbar-inner').children].map(n => n.className);
    expect(kids.slice(0, 2)).toEqual(['m-tabbar-class', 'm-tabbar-demo']);
    var src = appSource(resolve(root, 'teacher-mobile/shell.ts'));
    expect(src).toContain('Demo Mode');
    expect(src).toContain("'/login.html#signup'");
    expect(src).toContain('Reset Demo Data');
  });
});

describe('sign-in tagline', () => {
  it('matches the splash page on both sign-in pages', () => {
    var tagline = 'The Gradebook for Communicating Student Learning in BC';
    expect(readFileSync(resolve(root, 'login.html'), 'utf8')).toContain('<p class="auth-subtitle">' + tagline + '</p>');
    expect(readFileSync(resolve(root, 'teacher-mobile/index.html'), 'utf8')).toContain(
      '<p class="m-auth-subtitle">' + tagline + '</p>',
    );
  });
});
