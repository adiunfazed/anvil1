/** The last 7 days (oldest first, ending today) of a per-day value. Pure, unit-tested. */
export function last7(today: string, valueOn: (date: string) => number): { dates: string[]; values: number[]; days: number; avg: number } {
  const [y, m, d] = today.split('-').map(Number);
  const dates = Array.from({ length: 7 }, (_, i) => {
    const t = new Date(y, m - 1, d - 6 + i, 12);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  });
  const values = dates.map((x) => Math.max(0, valueOn(x) || 0));
  const logged = values.filter((v) => v > 0);
  return { dates, values, days: logged.length, avg: logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0 };
}
