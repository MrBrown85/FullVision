/**
 * data: the tests that were tests/data-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('data-dead-bridge-removed', () => {
  /**
   * Regression guard — the legacy Supabase bridge helpers (_doSync,
   * _syncToSupabase, _initRealtimeSync, _handleCrossTabChange,
   * _refreshFromSupabase, _deleteFromSupabase) were removed in Phase 6.1 of
   * the reconciliation plan (2026-04-20). They all short-circuited against
   * dropped legacy public-schema tables; writes now route through the v2
   * RPC dispatch + window.v2Queue instead.
   *
   * This test fails the moment any of those helpers gets re-introduced —
   * preventing a regression to the pre-v2 bridge pattern.
   */

  describe('legacy Supabase bridge helpers are gone (Phase 6.1)', () => {
    it('_doSync is undefined', () => {
      expect(typeof globalThis._doSync).toBe('undefined');
    });

    it('_syncToSupabase is undefined', () => {
      expect(typeof globalThis._syncToSupabase).toBe('undefined');
    });

    it('_initRealtimeSync is undefined', () => {
      expect(typeof globalThis._initRealtimeSync).toBe('undefined');
    });

    it('_handleCrossTabChange is undefined', () => {
      expect(typeof globalThis._handleCrossTabChange).toBe('undefined');
    });

    it('_refreshFromSupabase is undefined', () => {
      expect(typeof globalThis._refreshFromSupabase).toBe('undefined');
    });

    it('_deleteFromSupabase is undefined', () => {
      expect(typeof globalThis._deleteFromSupabase).toBe('undefined');
    });

    it('window.refreshFromSupabase is not re-exported', () => {
      expect(typeof window.refreshFromSupabase).toBe('undefined');
    });
  });
});

describe('data-display', () => {
  /**
   * Display name and sorting tests — shared/data.ts
   */

  describe('fullName', () => {
    it('concatenates firstName and lastName', () => {
      expect(fullName({ firstName: 'Jane', lastName: 'Doe' })).toBe('Jane Doe');
    });

    it('handles only firstName', () => {
      expect(fullName({ firstName: 'Jane', lastName: '' })).toBe('Jane');
    });

    it('handles only lastName', () => {
      expect(fullName({ firstName: '', lastName: 'Doe' })).toBe('Doe');
    });

    it('returns empty string when both empty', () => {
      expect(fullName({ firstName: '', lastName: '' })).toBe('');
    });
  });

  describe('displayName', () => {
    it('puts the preferred name before the last name', () => {
      expect(displayName({ preferred: 'Teddy', firstName: 'Theodore', lastName: 'Okafor' })).toBe('Teddy Okafor');
    });

    it('keeps a preferred name alone when there is no last name', () => {
      expect(displayName({ preferred: 'Zee', firstName: '', lastName: '' })).toBe('Zee');
    });

    it('falls back to fullName when no preferred', () => {
      expect(displayName({ firstName: 'Jane', lastName: 'Doe' })).toBe('Jane Doe');
    });

    it('falls back to fullName when preferred is empty', () => {
      expect(displayName({ preferred: '', firstName: 'Jane', lastName: 'Doe' })).toBe('Jane Doe');
    });
  });

  describe('displayNameFirst', () => {
    it('returns preferred when set', () => {
      expect(displayNameFirst({ preferred: 'JD', firstName: 'Jane', lastName: 'Doe' })).toBe('JD');
    });

    it('falls back to firstName', () => {
      expect(displayNameFirst({ firstName: 'Jane', lastName: 'Doe' })).toBe('Jane');
    });

    it('falls back to lastName when no firstName', () => {
      expect(displayNameFirst({ firstName: '', lastName: 'Doe' })).toBe('Doe');
    });

    it('returns empty string when all missing', () => {
      expect(displayNameFirst({ firstName: '', lastName: '' })).toBe('');
    });
  });

  describe('displayNameWithLast', () => {
    it('puts the preferred name before the last name', () => {
      expect(displayNameWithLast({ preferred: 'Bobby', firstName: 'Robert', lastName: 'Smith' })).toBe('Bobby Smith');
    });

    it('uses the first name when there is no preferred name', () => {
      expect(displayNameWithLast({ firstName: 'Jane', lastName: 'Doe' })).toBe('Jane Doe');
    });

    it('handles a missing last name', () => {
      expect(displayNameWithLast({ preferred: 'Cece', firstName: 'Cece', lastName: '' })).toBe('Cece');
    });
  });
});
