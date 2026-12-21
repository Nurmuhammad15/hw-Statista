import { describe, expect, it } from 'vitest';
import { collectLegacyGroups, legacySourceHash } from '../lib/legacy-import.js';

describe('legacy import preparation', () => {
  it('combines roster names from the old groups, attendance and submissions tables', () => {
    const groups = collectLegacyGroups({
      groups: [{ name: 'Elementary', students: ['Ali Valiyev'] }],
      attendance: [{ group_name: 'elementary', records: { 'Ali Valiyev': 'present', 'Vali Aliyev': 'absent' } }],
      submissions: [{ group_name: 'Elementary', student_name: 'Vali Aliyev' }],
    });

    expect(groups).toEqual([{
      name: 'Elementary',
      students: ['Ali Valiyev', 'Vali Aliyev'],
    }]);
  });

  it('rejects malformed roster data rather than silently skipping it', () => {
    expect(() => collectLegacyGroups({
      groups: [{ name: 'Elementary', students: 'Ali Valiyev' }],
      attendance: [],
      submissions: [],
    })).toThrow(/not an array/);
  });

  it('creates stable hashes independent of JSON object key order', () => {
    expect(legacySourceHash(1, 'submission', { data: { b: 2, a: 1 } }))
      .toBe(legacySourceHash(1, 'submission', { data: { a: 1, b: 2 } }));
    expect(legacySourceHash(1, 'submission', { data: { a: 1, b: 2 } }))
      .not.toBe(legacySourceHash(2, 'submission', { data: { a: 1, b: 2 } }));
  });
});
