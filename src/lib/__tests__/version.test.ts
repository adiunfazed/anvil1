import { describe, expect, it } from 'vitest';
import { cmpVersion } from '../version';

describe('cmpVersion (APK update check)', () => {
  it('orders numerically, not as text', () => {
    expect(cmpVersion('6.10.0', '6.9.0')).toBe(1);
    expect(cmpVersion('v6.9.0', '6.9.0')).toBe(0);
    expect(cmpVersion('6.9.0', '6.9.1')).toBe(-1);
    expect(cmpVersion('7', '6.99.99')).toBe(1);
  });
});
