import type { Entry } from '../data/types';
import { balanceDue } from './payments';

/** Entries given back with money still due, oldest first. */
export function owedEntries(delivered: Entry[]): Entry[] {
  return delivered.filter((e) => balanceDue(e) > 0).sort((a, b) => (a.updatedAt?.getTime() ?? 0) - (b.updatedAt?.getTime() ?? 0));
}
