/** Tests of the old computer app (teacher/), from tests/demo-mode-pill.test.js. They go with it. */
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
  it('is in the top bar only in Demo Mode', () => {
    expect(withDemo(false, () => renderDock('dashboard'))).not.toContain('tb-demo-pill');
    expect(withDemo(true, () => renderDock('dashboard'))).toContain('tb-demo-pill');
  });

  it('sits at the left, after Toggle Sidebar', () => {
    var html = withDemo(true, () => renderDock('dashboard'));
    var left = html.slice(html.indexOf('tb-left'), html.indexOf('tb-center'));
    expect(left.indexOf('toggleSidebar')).toBeGreaterThan(-1);
    expect(left.indexOf('tb-demo-pill')).toBeGreaterThan(left.indexOf('toggleSidebar'));
  });

  it('says what Demo Mode is and offers the ways out', () => {
    var html = withDemo(true, () => renderDock('dashboard'));
    var panel = html.slice(html.indexOf('tb-demo-panel'), html.indexOf('tb-center'));
    expect(panel).toContain('Demo Mode');
    expect(panel).toContain('A sample Science 8 class. Nothing is saved to an account.');
    expect(panel).toContain('href="/login.html#signup" data-action="leaveDemoMode">Create an Account</a>');
    expect(panel).toContain('href="/login.html" data-action="leaveDemoMode">Sign In</a>');
    expect(panel).toContain('data-action="resetDemoData">Reset Demo Data</button>');
  });

  it('keeps Reset Demo Data in the account menu too', () => {
    var html = withDemo(true, () => renderDock('dashboard'));
    var menu = html.slice(html.indexOf('tb-user-dropdown'));
    expect(menu).toContain('data-action="resetDemoData"');
  });

  it('runs one shared reset on both apps', () => {
    expect(typeof window.resetDemoData).toBe('function');
    var ui = appSource(resolve(root, 'teacher/ui.ts'));
    expect(ui).toContain('await window.resetDemoData()');
  });
});
