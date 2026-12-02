import { describe, expect, it } from 'vitest';
import { CHANGELOG, releasesSince } from '../changelog';
import { APP_VERSION, cmpVersion } from '../version';

describe('changelog', () => {
  it('has an entry for the current version, newest first', () => {
    expect(CHANGELOG[0].version).toBe(APP_VERSION);
    for (let i = 1; i < CHANGELOG.length; i++) expect(cmpVersion(CHANGELOG[i - 1].version, CHANGELOG[i].version)).toBe(1);
  });
  it('shows only what is new since the version last seen', () => {
    expect(releasesSince('6.9.0', '6.10.0', cmpVersion).map((r) => r.version)).toEqual(['6.10.0']);
    expect(releasesSince('6.8.0', '6.10.0', cmpVersion).map((r) => r.version)).toEqual(['6.10.0', '6.9.0']);
    expect(releasesSince('6.10.0', '6.10.0', cmpVersion)).toEqual([]);
  });
});
