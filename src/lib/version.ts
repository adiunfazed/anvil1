/** Shown in You and reported in the admin panel. Bump with package.json on each release. */
export const APP_VERSION = '6.14.0';

/** Compare "6.10.2"-style versions (a leading "v" is fine): -1, 0 or 1. */
export function cmpVersion(a: string, b: string): number {
  const p = (s: string) => s.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pa = p(a);
  const pb = p(b);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0) ? 1 : -1;
  return 0;
}
