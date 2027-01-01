import { trackUrl } from '../lib/track';

// The current status links by entry number, kept by TracksProvider, for code that builds
// WhatsApp messages outside React.
export const currentTrackTokens = new Map<string, string>();

/** This entry's status link, or null when it has none (yet). */
export function statusLinkFor(entryId: string): string | null {
  const token = currentTrackTokens.get(entryId);
  return token ? trackUrl(window.location.origin, token) : null;
}
