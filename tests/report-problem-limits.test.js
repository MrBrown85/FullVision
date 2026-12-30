/** Report a Problem cuts each field to what the database takes (shared/data-server-calls.ts). */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { describe, expect, it } from 'vitest';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

describe('report-problem', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

  describe('Report a Problem', () => {
    it('caps each field at the database limits before sending', () => {
      const src = appSource(resolve(root, 'shared/data-server-calls.ts'));
      const body = src.slice(src.indexOf('const submitSupportReport = function'));
      expect(body).toContain('.slice(0, 200)');
      expect(body).toContain('.slice(0, 5000)');
      expect(body).toContain('.slice(0, 300)');
      expect(body).toContain('.slice(0, 100)');
    });
  });
});
