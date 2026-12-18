/* The saved copies' doorway (shared/class-copies.ts) on localStorage: the same keys and text as before it, answered
   at once, and read from storage each time because another tab writes there too. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ClassCopies } from '../shared/class-copies.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

beforeEach(() => localStorage.clear());

describe('ClassCopies', () => {
  it('keeps a class’s part, and the teacher’s, under the key each has always had', () => {
    ClassCopies.set('scores', A, '{"s1":[]}');
    ClassCopies.set('courses', null, '{}');
    ClassCopies.set('obs-templates', 'teacher', '[]');
    ClassCopies.set('comment-templates', null, '[1]');
    ClassCopies.set('comment-templates', 'demo', '[2]');
    expect(localStorage.getItem('gb-scores-' + A)).toBe('{"s1":[]}');
    expect(localStorage.getItem('gb-courses')).toBe('{}');
    expect(localStorage.getItem('gb-obs-templates-teacher')).toBe('[]');
    expect(localStorage.getItem('gb-comment-templates')).toBe('[1]');
    expect(localStorage.getItem('gb-comment-templates-demo')).toBe('[2]');
  });

  it('reads storage each time, so another tab’s write is seen', () => {
    expect(ClassCopies.get('scores', A)).toBeNull();
    expect(ClassCopies.has('scores', A)).toBe(false);
    localStorage.setItem('gb-scores-' + A, 'theirs');
    expect(ClassCopies.get('scores', A)).toBe('theirs');
    expect(ClassCopies.has('scores', A)).toBe(true);
    ClassCopies.remove('scores', A);
    expect(localStorage.getItem('gb-scores-' + A)).toBeNull();
  });

  it('throws what the browser throws when a copy cannot be kept', () => {
    const real = localStorage.setItem;
    const full = Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    localStorage.setItem = () => {
      throw full;
    };
    try {
      expect(() => ClassCopies.set('scores', A, 'x')).toThrow(full);
    } finally {
      localStorage.setItem = real;
    }
  });

  it('reads a copy’s value, with a fallback for one missing, null or unreadable', () => {
    expect(ClassCopies.parsed('comment-templates', null, [])).toEqual([]);
    localStorage.setItem('gb-comment-templates', 'null');
    expect(ClassCopies.parsed('comment-templates', null, [])).toEqual([]);
    localStorage.setItem('gb-comment-templates', '{not json');
    expect(ClassCopies.parsed('comment-templates', null, [])).toEqual([]);
    localStorage.setItem('gb-comment-templates-demo', '[{"text":"x"}]');
    expect(ClassCopies.parsed('comment-templates', 'demo', [])).toEqual([{ text: 'x' }]);
  });

  it('saves without throwing when asked to try, and says whether it did', () => {
    expect(ClassCopies.trySet('comment-templates', null, '[1]')).toBe(true);
    expect(localStorage.getItem('gb-comment-templates')).toBe('[1]');
    const real = localStorage.setItem;
    localStorage.setItem = () => {
      throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    };
    try {
      expect(ClassCopies.trySet('comment-templates', null, '[2]')).toBe(false);
    } finally {
      localStorage.setItem = real;
    }
    expect(localStorage.getItem('gb-comment-templates')).toBe('[1]');
  });

  it('has no key for a part that is not a copy', () => {
    expect(() => ClassCopies.key('category-draft', A)).toThrow('Not a saved copy: category-draft');
  });

  it('says which copy a key is', () => {
    expect(ClassCopies.partOf('gb-grade-returns-' + A)).toEqual({ part: 'grade-returns', cid: A });
    expect(ClassCopies.partOf('gb-courses')).toEqual({ part: 'courses', cid: '' });
    expect(ClassCopies.partOf('gb-category-draft-' + A)).toBeNull();
    expect(ClassCopies.partOf('gb-config')).toBeNull();
  });

  it('lists the classes a part is saved for, as storage has them', () => {
    localStorage.setItem('gb-bundle-meta-' + B, '{}');
    localStorage.setItem('gb-scores-' + A, '{}');
    localStorage.setItem('gb-bundle-meta-' + A, '{}');
    expect(ClassCopies.classes('bundle-meta')).toEqual([B, A]);
    expect(ClassCopies.classes('statuses')).toEqual([]);
  });

  it('removes some classes’ copies, and no other class’s, the teacher’s or what is only here', () => {
    const kept = ['gb-scores-' + B, 'gb-courses', 'gb-config', 'gb-category-draft-' + A, 'gb-quiz-unsent-' + A];
    const gone = ['gb-scores-' + A, 'gb-bundle-meta-' + A, 'gb-units-' + A, 'gb-goal-dates-' + A];
    [...kept, ...gone].forEach(key => localStorage.setItem(key, '1'));
    ClassCopies.removeClasses(cid => cid === A);
    kept.forEach(key => expect(localStorage.getItem(key), key).toBe('1'));
    gone.forEach(key => expect(localStorage.getItem(key), key).toBeNull());
  });

  it('clears every copy and nothing else', () => {
    ['gb-scores-' + A, 'gb-courses', 'gb-comment-templates-demo', 'gb-competency-descriptors'].forEach(key =>
      localStorage.setItem(key, '1'),
    );
    ['gb-config', 'gb-category-draft-' + A, 'fv-sync-queue-v1'].forEach(key => localStorage.setItem(key, '1'));
    ClassCopies.clear();
    const left = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    expect(left.sort()).toEqual(['fv-sync-queue-v1', 'gb-category-draft-' + A, 'gb-config']);
  });

  it('never throws from a wipe: what storage will not give up stays', () => {
    localStorage.setItem('gb-scores-' + A, '1');
    const real = localStorage.removeItem;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    localStorage.removeItem = () => {
      throw new Error('refused');
    };
    try {
      expect(() => ClassCopies.clear()).not.toThrow();
      expect(() => ClassCopies.removeClasses(() => true)).not.toThrow();
    } finally {
      localStorage.removeItem = real;
      warn.mockRestore();
    }
    expect(localStorage.getItem('gb-scores-' + A)).toBe('1');
  });

  it('is ready at once: localStorage has nothing to wait for', async () => {
    await expect(ClassCopies.ready(A)).resolves.toBeUndefined();
  });

  it('hands on another tab’s storage event', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const heard = () => {};
    ClassCopies.onOtherTab(heard);
    expect(add).toHaveBeenCalledWith('storage', heard);
    add.mockRestore();
  });
});

describe('the data layer saves a copy as it saves any value', () => {
  const CID = A;
  const withFullStorage = run => {
    const real = localStorage.setItem;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    localStorage.setItem = (key, value) => {
      if (key === 'gb-scores-' + CID) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      return real.call(localStorage, key, value);
    };
    try {
      return run();
    } finally {
      localStorage.setItem = real;
      warn.mockRestore();
    }
  };

  it('a copy that will not fit is refused, its class’s record is unopenable, and an unlabelled one is on the sync dot', () => {
    localStorage.setItem('gb-bundle-meta-' + CID, '{"owner":"teacher-a","version":3,"noSendUp":true}');
    expect(withFullStorage(() => _saveCopy('scores', CID, '{}', 'copy'))).toBe(false);
    expect(_storageFullKeys.has('gb-scores-' + CID)).toBe(false);
    // No owner or version to open it from; the lock a discarded save left stays (shared/data-class-bundle.ts).
    expect(JSON.parse(localStorage.getItem('gb-bundle-meta-' + CID))).toEqual({ noSendUp: true });
    expect(withFullStorage(() => _saveCopy('scores', CID, '{}'))).toBe(false);
    expect(_storageFullKeys.has('gb-scores-' + CID)).toBe(true);
    expect(_saveCopy('scores', CID, '{"a":1}')).toBe(true);
    expect(_storageFullKeys.has('gb-scores-' + CID)).toBe(false);
    expect(_readCopy('scores', CID, {})).toEqual({ a: 1 });
    expect(_readCopy('statuses', CID, 'none')).toBe('none');
  });
});
