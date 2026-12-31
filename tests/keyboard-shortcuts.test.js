import { appSource } from './helpers/app-source.js';
import './setup.js';
import { describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('Help button', () => {
  it('the phone Settings sheet links to the help site', () => {
    const src = appSource(resolve(root, 'teacher-mobile/settings-sheet.ts'));
    expect(src).toContain('href="/help" target="_blank" rel="noopener"');
  });
});
